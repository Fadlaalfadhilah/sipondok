import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  Eye,
  FileImage,
  Printer,
  ReceiptText,
  Search,
  Settings2,
  ShieldCheck,
  User,
  XCircle,
} from 'lucide-react';
import { DataPagination } from '../../components/ui/DataPagination';
import { EmptyState } from '../../components/ui/EmptyState';
import { TableRowsSkeleton } from '../../components/ui/LoadingSkeleton';
import { ModalDrawer } from '../../components/ui/ModalDrawer';
import { SantriClassSelector } from '../../components/ui/SantriClassSelector';
import { useToast } from '../../components/ui/ToastProvider';
import { useSipondokData } from '../../context/SipondokDataContext';
import type {
  MetodePembayaran,
  PembayaranRow,
  RekeningBsiSetting,
  SantriRow,
  StatusVerifikasi,
  TunggakanRow,
} from '../../types/sipondok';
import {
  extractSortedKelasOptions,
  formatRupiah,
  formatTanggalIndonesia,
  getStatusVerifikasiLabel,
  validatePaymentNominalAgainstRemaining,
} from '../../utils/sipondokLogic';

const JENIS_LIST = [
  'Pembayaran 4 Bulanan',
  'Daftar Ulang Tahunan',
  'Kegiatan Panggung',
  'Ujian',
  'Lainnya',
];

const PAGE_SIZE = 6;

function statusBadgeStyle(status: StatusVerifikasi) {
  if (status === 'sah') {
    return 'border-[#194B3C]/30 bg-[#194B3C]/10 text-[#123D32] dark:border-[#C6A66B]/30 dark:bg-[#194B3C]/40 dark:text-[#C6A66B]';
  }
  if (status === 'menunggu_verifikasi') {
    return 'border-[#C6A66B]/60 bg-[#C6A66B]/20 text-[#7A5D24] dark:bg-[#C6A66B]/15 dark:text-[#E2C893]';
  }
  return 'border-[#762F3B]/40 bg-[#762F3B]/10 text-[#762F3B] dark:border-[#E89AA6]/40 dark:bg-[#762F3B]/25 dark:text-[#F0ABB6]';
}

export function PembayaranPage() {
  const {
    listSantri,
    listPembayaran,
    listTunggakan,
    createPembayaran,
    getPaymentSettings,
    updatePaymentSettings,
    verifyPembayaran,
    getPembayaranProofUrl,
    openSantriDetail,
    routeIntent,
    clearRouteIntent,
  } = useSipondokData();
  const { showToast } = useToast();

  const [daftarSantri, setDaftarSantri] = useState<SantriRow[]>([]);
  const [daftarPembayaran, setDaftarPembayaran] = useState<PembayaranRow[]>([]);
  const [daftarTunggakan, setDaftarTunggakan] = useState<TunggakanRow[]>([]);
  const [rekeningBsi, setRekeningBsi] = useState<RekeningBsiSetting | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [selectedSantriId, setSelectedSantriId] = useState<string>('');
  const [selectedTunggakanId, setSelectedTunggakanId] = useState<string>('');
  const [jenisPembayaran, setJenisPembayaran] = useState(JENIS_LIST[0]);
  const [metodePembayaran, setMetodePembayaran] =
    useState<MetodePembayaran>('Tunai');
  const [nominalInput, setNominalInput] = useState('');
  const [tanggalBayar, setTanggalBayar] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [historyQuery, setHistoryQuery] = useState('');
  const [kelasFilter, setKelasFilter] = useState('');
  const [methodFilter, setMethodFilter] = useState<'semua' | MetodePembayaran>(
    'semua'
  );
  const [statusFilter, setStatusFilter] = useState<'semua' | StatusVerifikasi>(
    'semua'
  );
  const [page, setPage] = useState(1);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [lastReceipt, setLastReceipt] = useState<PembayaranRow | null>(null);
  const [selectedTx, setSelectedTx] = useState<PembayaranRow | null>(null);

  // Modal Pengaturan Rekening BSI
  const [bsiModalOpen, setBsiModalOpen] = useState(false);
  const [bsiNamaBank, setBsiNamaBank] = useState('Bank Syariah Indonesia (BSI)');
  const [bsiNomorRekening, setBsiNomorRekening] = useState('');
  const [bsiAtasNama, setBsiAtasNama] = useState('');
  const [bsiKeterangan, setBsiKeterangan] = useState('');
  const [savingBsi, setSavingBsi] = useState(false);
  const [bsiError, setBsiError] = useState('');

  // Verifikasi Bukti Transfer
  const [verifyingId, setVerifyingId] = useState<number | null>(null);
  const [rejectTarget, setRejectTarget] = useState<PembayaranRow | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState('');

  // Pratinjau Bukti Transfer
  const [proofTx, setProofTx] = useState<PembayaranRow | null>(null);
  const [proofUrl, setProofUrl] = useState<string | null>(null);
  const [proofLoading, setProofLoading] = useState(false);
  const [proofError, setProofError] = useState('');

  async function loadAll(qVal = historyQuery) {
    setLoading(true);
    setLoadError('');
    try {
      const [sRows, pRows, tRows, bsiData] = await Promise.all([
        listSantri('', ''),
        listPembayaran(qVal),
        listTunggakan(),
        getPaymentSettings().catch(() => null),
      ]);
      setDaftarSantri(sRows);
      setDaftarPembayaran(pRows);
      setDaftarTunggakan(tRows);
      if (bsiData) {
        setRekeningBsi(bsiData);
      }
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Gagal memuat data pembayaran.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll('');
  }, []);

  useEffect(() => {
    if (routeIntent?.santriId && daftarSantri.length > 0) {
      setSelectedSantriId(String(routeIntent.santriId));
      if (routeIntent.tunggakanId) {
        setSelectedTunggakanId(String(routeIntent.tunggakanId));
        const found = daftarTunggakan.find(
          (t) => t.id === routeIntent.tunggakanId
        );
        if (found) {
          setJenisPembayaran(found.jenis_tagihan);
          setNominalInput(String(found.sisa_nominal));
        }
      }
      clearRouteIntent();
    }
  }, [routeIntent, daftarSantri, daftarTunggakan, clearRouteIntent]);

  const parsedSantriId = Number(selectedSantriId);
  const selectedSantri = daftarSantri.find((s) => s.id === parsedSantriId);
  const tunggakanSantri = daftarTunggakan.filter(
    (t) => t.santri_id === parsedSantriId && t.status_lunas !== 'lunas'
  );
  const selectedTunggakanObj = tunggakanSantri.find(
    (t) => String(t.id) === selectedTunggakanId
  );

  const parsedNominal = Number(nominalInput.replace(/\D/g, ''));
  const kasirNominalValidation = selectedTunggakanObj
    ? validatePaymentNominalAgainstRemaining({
        nominal: parsedNominal,
        sisaNominal: Number(selectedTunggakanObj.sisa_nominal),
      })
    : null;

  const pendingVerificationList = daftarPembayaran.filter(
    (p) => p.status_verifikasi === 'menunggu_verifikasi'
  );

  const kelasOptions = extractSortedKelasOptions([
    ...daftarSantri,
    ...daftarPembayaran,
  ]);
  const normalizedKelasFilter = kelasFilter.trim().toLowerCase();
  const filteredHistory = daftarPembayaran.filter((p) => {
    const matchKelas =
      !normalizedKelasFilter ||
      String(p.kelas ?? '').trim().toLowerCase() === normalizedKelasFilter;
    const matchMethod =
      methodFilter === 'semua' || p.metode_pembayaran === methodFilter;
    const matchStatus =
      statusFilter === 'semua' || p.status_verifikasi === statusFilter;
    return matchKelas && matchMethod && matchStatus;
  });
  const totalPages = Math.max(1, Math.ceil(filteredHistory.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedHistory = filteredHistory.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg('');

    if (!parsedSantriId) {
      setErrorMsg('Pilih santri terlebih dahulu.');
      return;
    }

    if (!Number.isFinite(parsedNominal) || parsedNominal <= 0) {
      setErrorMsg('Masukkan nominal pembayaran yang valid (> Rp0).');
      return;
    }

    if (selectedTunggakanObj && kasirNominalValidation && !kasirNominalValidation.ok) {
      setErrorMsg(
        kasirNominalValidation.error ??
          'Nominal pembayaran melebihi sisa tagihan.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const created = await createPembayaran({
        santri_id: parsedSantriId,
        tunggakan_id: selectedTunggakanId ? Number(selectedTunggakanId) : null,
        jenis_pembayaran: jenisPembayaran,
        metode_pembayaran: metodePembayaran,
        nominal: parsedNominal,
        tanggal_bayar: tanggalBayar,
        status_verifikasi: 'sah',
      });

      setLastReceipt(created);
      setNominalInput('');
      setSelectedTunggakanId('');
      showToast({
        variant: 'success',
        title: 'Pembayaran Disahkan',
        message: `Kuitansi ${created.nomor_kuitansi} sebesar ${formatRupiah(Number(created.nominal))} tersimpan.`,
      });
      await loadAll();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Transaksi gagal disimpan. Data tidak dicatat.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  function openBsiSettingsModal() {
    setBsiError('');
    setBsiNamaBank(
      rekeningBsi?.nama_bank ?? 'Bank Syariah Indonesia (BSI)'
    );
    setBsiNomorRekening(rekeningBsi?.nomor_rekening ?? '');
    setBsiAtasNama(rekeningBsi?.atas_nama ?? '');
    setBsiKeterangan(rekeningBsi?.keterangan ?? '');
    setBsiModalOpen(true);
  }

  async function handleSaveBsiSettings(e: FormEvent) {
    e.preventDefault();
    setBsiError('');
    setSavingBsi(true);
    try {
      const updated = await updatePaymentSettings({
        nama_bank: bsiNamaBank,
        nomor_rekening: bsiNomorRekening,
        atas_nama: bsiAtasNama,
        keterangan: bsiKeterangan,
      });
      setRekeningBsi(updated);
      setBsiModalOpen(false);
      showToast({
        variant: 'success',
        title: 'Rekening BSI Diperbarui',
        message: `Informasi rekening ${updated.nomor_rekening} (${updated.atas_nama}) kini tampil ke seluruh Wali Santri.`,
      });
    } catch (err) {
      setBsiError(
        err instanceof Error
          ? err.message
          : 'Gagal memperbarui rekening BSI.'
      );
    } finally {
      setSavingBsi(false);
    }
  }

  async function handleApprovePayment(p: PembayaranRow) {
    setVerifyingId(p.id);
    try {
      const updated = await verifyPembayaran(p.id, { decision: 'sah' });
      showToast({
        variant: 'success',
        title: 'Pembayaran Disetujui & Sah',
        message: `Pembayaran ${updated.nama_santri} sebesar ${formatRupiah(Number(updated.nominal))} disahkan dan sisa tagihan diperbarui.`,
      });
      if (selectedTx?.id === p.id) {
        setSelectedTx(updated);
      }
      await loadAll();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Verifikasi Gagal',
        message:
          err instanceof Error
            ? err.message
            : 'Gagal menyetujui pembayaran.',
      });
    } finally {
      setVerifyingId(null);
    }
  }

  async function handleConfirmReject(e: FormEvent) {
    e.preventDefault();
    if (!rejectTarget) return;
    const cleanReason = rejectReason.trim();
    if (cleanReason.length < 3) {
      setRejectError('Alasan penolakan wajib diisi minimal 3 karakter.');
      return;
    }

    setVerifyingId(rejectTarget.id);
    setRejectError('');
    try {
      const updated = await verifyPembayaran(rejectTarget.id, {
        decision: 'ditolak',
        alasan_penolakan: cleanReason,
      });
      showToast({
        variant: 'info',
        title: 'Pembayaran Ditolak',
        message: `Pengajuan ${updated.nama_santri} ditolak. Sisa tagihan tidak dikurangi.`,
      });
      if (selectedTx?.id === rejectTarget.id) {
        setSelectedTx(updated);
      }
      setRejectTarget(null);
      setRejectReason('');
      await loadAll();
    } catch (err) {
      setRejectError(
        err instanceof Error ? err.message : 'Gagal menolak pembayaran.'
      );
    } finally {
      setVerifyingId(null);
    }
  }

  async function handleOpenProof(p: PembayaranRow) {
    setProofTx(p);
    setProofUrl(null);
    setProofError('');
    setProofLoading(true);
    try {
      const signed = await getPembayaranProofUrl(p.id);
      setProofUrl(signed);
    } catch (err) {
      setProofError(
        err instanceof Error
          ? err.message
          : 'Gagal memuat bukti transfer.'
      );
    } finally {
      setProofLoading(false);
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

      {/* Ringkasan Rekening BSI yang Dikelola Admin */}
      <section className="luxury-card rounded-2xl p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#C6A66B]/45 bg-[#123D32] text-[#C6A66B]">
              <Building2 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#C6A66B]">
                Informasi Rekening Transfer BSI
              </p>
              <p className="mt-0.5 text-sm font-bold text-[#123D32] dark:text-[#FFFDF8]">
                {rekeningBsi?.nama_bank ?? 'Bank Syariah Indonesia (BSI)'} ·{' '}
                <span className="tabular-nums">
                  {rekeningBsi?.nomor_rekening ?? '7123456789'}
                </span>
              </p>
              <p className="text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                a.n.{' '}
                <strong>
                  {rekeningBsi?.atas_nama ??
                    "Pondok Pesantren Ulumul Qur'an Putra"}
                </strong>
                {rekeningBsi?.keterangan ? ` · ${rekeningBsi.keterangan}` : ''}
              </p>
              {rekeningBsi?.migrationRequired && (
                <p className="mt-1 text-[11px] font-semibold text-[#762F3B] dark:text-[#F0ABB6]">
                  Catatan DB: Jalankan migrasi{' '}
                  <code>202612150001_payment_verification_and_bsi.sql</code> di
                  SQL Editor Supabase agar perubahan rekening &amp; verifikasi bukti transfer tersimpan di PostgreSQL.
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={openBsiSettingsModal}
            className="luxury-btn-outline inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
          >
            <Settings2 className="h-3.5 w-3.5 text-[#C6A66B]" />
            <span>Kelola Rekening BSI</span>
          </button>
        </div>
      </section>

      {/* Antrean Verifikasi Bukti Transfer dari Wali Santri */}
      {pendingVerificationList.length > 0 && (
        <section
          aria-label="Antrean verifikasi pembayaran wali santri"
          className="luxury-card overflow-hidden rounded-2xl border-[#C6A66B]/60"
        >
          <div className="border-b border-[#E5DCCB] bg-[#F2ECE0]/70 px-4 py-4 sm:px-6 dark:border-[#C6A66B]/20 dark:bg-[#0B261F]/80">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#C6A66B]" />
                <h2 className="text-sm font-bold text-[#123D32] dark:text-[#FFFDF8]">
                  Antrean Verifikasi Pembayaran Wali ({pendingVerificationList.length})
                </h2>
              </div>
              <span className="rounded-md border border-[#C6A66B]/60 bg-[#C6A66B]/20 px-2.5 py-0.5 text-[11px] font-bold text-[#7A5D24] dark:text-[#E2C893]">
                Perlu Persetujuan Admin
              </span>
            </div>
            <p className="mt-1 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
              Periksa bukti transfer sebelum menyetujui. Sisa tagihan baru berkurang setelah Admin klik Setujui.
            </p>
          </div>

          <div className="divide-y divide-[#E5DCCB]/70 dark:divide-[#C6A66B]/15">
            {pendingVerificationList.map((p) => {
              const busy = verifyingId === p.id;
              return (
                <div
                  key={p.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[#252822] dark:text-[#FFFDF8]">
                        {p.nama_santri}
                      </span>
                      <span className="text-xs text-[#5A5C52] tabular-nums dark:text-[#C9C2B0]">
                        ({p.nomor_induk} · {p.kelas})
                      </span>
                    </div>
                    <p className="text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                      {p.jenis_pembayaran} · {p.metode_pembayaran} ·{' '}
                      <span className="tabular-nums">
                        {formatTanggalIndonesia(p.tanggal_bayar)}
                      </span>{' '}
                      · <span className="tabular-nums">{p.nomor_kuitansi}</span>
                    </p>
                    {p.catatan_wali && (
                      <p className="text-xs text-[#194B3C] dark:text-[#C6A66B]">
                        Catatan wali: {p.catatan_wali}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
                    <span className="text-base font-bold text-[#123D32] tabular-nums dark:text-[#C6A66B] mr-2">
                      {formatRupiah(Number(p.nominal))}
                    </span>

                    {p.bukti_transfer && (
                      <button
                        type="button"
                        onClick={() => void handleOpenProof(p)}
                        className="luxury-btn-outline inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold"
                      >
                        <FileImage className="h-3.5 w-3.5 text-[#C6A66B]" />
                        <span>Bukti</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleApprovePayment(p)}
                      className="luxury-btn-emerald inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{busy ? 'Memproses...' : 'Setujui'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setRejectTarget(p);
                        setRejectReason('');
                        setRejectError('');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#762F3B]/50 bg-[#762F3B]/10 px-3 py-1.5 text-xs font-bold text-[#762F3B] hover:bg-[#762F3B]/20 disabled:opacity-50 dark:text-[#F0ABB6]"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      <span>Tolak</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Form Catat Pembayaran (DB Transaction) */}
        <section className="xl:col-span-5 min-w-0 space-y-5">
          <div className="luxury-card rounded-2xl p-5 sm:p-6">
            <div className="border-b border-[#E5DCCB] pb-4 dark:border-[#C6A66B]/20">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#C6A66B]">
                Loket Kasir Pondok
              </p>
              <h2 className="mt-0.5 text-base font-bold text-[#123D32] dark:text-[#FFFDF8]">
                Catat &amp; Sahkan Pembayaran
              </h2>
              <p className="mt-0.5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                Pembayaran dan pembaruan sisa tunggakan diproses atomik dalam satu transaksi aman.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              {errorMsg && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-[#762F3B]/45 bg-[#FFFDF8] px-3.5 py-2.5 text-xs text-[#762F3B] dark:bg-[#2A1418] dark:text-[#E89AA6]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <SantriClassSelector
                idPrefix="pay"
                santriList={daftarSantri}
                value={selectedSantriId}
                onChange={(val) => {
                  setSelectedSantriId(val);
                  setSelectedTunggakanId('');
                }}
                required
                layout="stack"
                inputClassName="luxury-input px-3.5 py-2.5 text-sm"
                kelasLabel="1. Pilih Kelas Santri"
                santriLabel="2. Pilih Santri (Nama · Nomor Induk)"
              />

              {selectedSantri && (
                <div>
                  <label
                    htmlFor="pay-tunggakan"
                    className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
                  >
                    Tautkan ke Tagihan Tunggakan (Opsional)
                  </label>
                  <select
                    id="pay-tunggakan"
                    value={selectedTunggakanId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedTunggakanId(val);
                      const found = tunggakanSantri.find(
                        (t) => String(t.id) === val
                      );
                      if (found) {
                        setJenisPembayaran(found.jenis_tagihan);
                      }
                    }}
                    className="luxury-input px-3.5 py-2 text-xs font-medium"
                  >
                    <option value="">
                      — Pembayaran umum tanpa potongan tagihan —
                    </option>
                    {tunggakanSantri.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.jenis_tagihan} ({t.keterangan}) — Sisa{' '}
                        {formatRupiah(Number(t.sisa_nominal))}
                      </option>
                    ))}
                  </select>
                  {selectedTunggakanObj && (
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#5A5C52] dark:text-[#C9C2B0]">
                      <span>
                        Maks. sisa tagihan:{' '}
                        <strong className="tabular-nums text-[#123D32] dark:text-[#C6A66B]">
                          {formatRupiah(Number(selectedTunggakanObj.sisa_nominal))}
                        </strong>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setNominalInput(String(selectedTunggakanObj.sisa_nominal))
                        }
                        className="font-bold text-[#194B3C] underline dark:text-[#C6A66B]"
                      >
                        Isi Sisa Penuh
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="pay-jenis"
                    className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
                  >
                    Jenis Pembayaran
                  </label>
                  <select
                    id="pay-jenis"
                    value={jenisPembayaran}
                    onChange={(e) => setJenisPembayaran(e.target.value)}
                    className="luxury-input px-3 py-2 text-xs font-medium"
                  >
                    {JENIS_LIST.map((j) => (
                      <option key={j} value={j}>
                        {j}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="pay-metode"
                    className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
                  >
                    Metode Pembayaran
                  </label>
                  <select
                    id="pay-metode"
                    value={metodePembayaran}
                    onChange={(e) =>
                      setMetodePembayaran(e.target.value as MetodePembayaran)
                    }
                    className="luxury-input px-3 py-2 text-xs font-medium"
                  >
                    <option value="Tunai">Tunai</option>
                    <option value="Transfer BSI">Transfer BSI</option>
                    <option value="Virtual Account BSI">
                      Virtual Account BSI
                    </option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="pay-nominal"
                    className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
                  >
                    Nominal (Rp)
                  </label>
                  <input
                    id="pay-nominal"
                    type="text"
                    inputMode="numeric"
                    value={nominalInput}
                    onChange={(e) => {
                      setNominalInput(e.target.value.replace(/[^\d]/g, ''));
                      setErrorMsg('');
                    }}
                    placeholder="800000"
                    className="luxury-input px-3.5 py-2 text-sm tabular-nums font-bold"
                  />
                </div>
                <div>
                  <label
                    htmlFor="pay-tanggal"
                    className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
                  >
                    Tanggal Bayar
                  </label>
                  <input
                    id="pay-tanggal"
                    type="date"
                    value={tanggalBayar}
                    onChange={(e) => setTanggalBayar(e.target.value)}
                    className="luxury-input px-3.5 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>

              {nominalInput &&
                kasirNominalValidation &&
                !kasirNominalValidation.ok && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-[#762F3B]/45 bg-[#762F3B]/10 px-3 py-2 text-[11px] font-semibold text-[#762F3B] dark:text-[#F0ABB6]"
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{kasirNominalValidation.error}</span>
                  </div>
                )}

              <button
                type="submit"
                disabled={
                  submitting ||
                  !selectedSantriId ||
                  Boolean(
                    nominalInput &&
                      kasirNominalValidation &&
                      !kasirNominalValidation.ok
                  )
                }
                className="luxury-btn-emerald inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {submitting
                    ? 'Menyimpan Transaksi...'
                    : 'Sahkan & Simpan Pembayaran'}
                </span>
              </button>
            </form>
          </div>

          {lastReceipt && (
            <div className="luxury-card rounded-2xl border-[#C6A66B]/60 bg-gradient-to-br from-[#FFFDF8] to-[#F2ECE0] p-5 dark:from-[#16473A] dark:to-[#123D32]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[#123D32] dark:text-[#FFFDF8]">
                  <ReceiptText className="h-4 w-4 shrink-0 text-[#C6A66B]" />
                  <h3 className="text-sm font-bold">
                    Kuitansi Pembayaran Sah
                  </h3>
                </div>
                <span className="rounded-md border border-[#C6A66B]/45 bg-[#FFFDF8] px-2 py-0.5 text-xs font-bold text-[#123D32] tabular-nums dark:bg-[#0B261F] dark:text-[#C6A66B]">
                  {lastReceipt.nomor_kuitansi}
                </span>
              </div>
              <dl className="mt-3.5 space-y-2 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                <div className="flex justify-between gap-3">
                  <dt className="shrink-0">Santri</dt>
                  <dd className="text-right font-bold text-[#252822] dark:text-[#FFFDF8]">
                    {lastReceipt.nama_santri} ({lastReceipt.nomor_induk})
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="shrink-0">Jenis &amp; Metode</dt>
                  <dd className="text-right font-semibold text-[#252822] dark:text-[#FFFDF8]">
                    {lastReceipt.jenis_pembayaran} ·{' '}
                    {lastReceipt.metode_pembayaran}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="shrink-0">Nominal Disahkan</dt>
                  <dd className="text-right font-bold text-[#123D32] tabular-nums dark:text-[#C6A66B]">
                    {formatRupiah(Number(lastReceipt.nominal))}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="shrink-0">Tanggal</dt>
                  <dd className="text-right tabular-nums">
                    {formatTanggalIndonesia(lastReceipt.tanggal_bayar)}
                  </dd>
                </div>
              </dl>
              <button
                type="button"
                onClick={() => window.print()}
                className="luxury-btn-outline mt-4 inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
              >
                <Printer className="h-3.5 w-3.5 text-[#C6A66B]" />
                <span>Cetak Kuitansi</span>
              </button>
            </div>
          )}
        </section>

        {/* Riwayat Pembayaran */}
        <section className="luxury-card xl:col-span-7 min-w-0 overflow-hidden rounded-2xl self-start">
          <div className="border-b border-[#E5DCCB] p-4 sm:p-6 space-y-3.5 dark:border-[#C6A66B]/20">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#C6A66B]">
                Arsip Kuitansi
              </p>
              <h2 className="mt-0.5 text-base font-bold text-[#123D32] dark:text-[#FFFDF8]">
                Riwayat Pembayaran &amp; Verifikasi Klaim
              </h2>
              <p className="mt-0.5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                Menampilkan seluruh pembayaran tersimpan beserta status verifikasi dan bukti transfer.
              </p>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
              <select
                aria-label="Filter kelas pembayaran"
                value={kelasFilter}
                onChange={(e) => {
                  setKelasFilter(e.target.value);
                  setPage(1);
                }}
                className="luxury-input w-full sm:w-40 px-3.5 py-2.5 text-xs font-semibold"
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
                <label htmlFor="cari-riwayat-bayar" className="sr-only">
                  Cari riwayat pembayaran
                </label>
                <input
                  id="cari-riwayat-bayar"
                  type="text"
                  value={historyQuery}
                  onChange={(e) => {
                    const val = e.target.value;
                    setHistoryQuery(val);
                    setPage(1);
                    void loadAll(val);
                  }}
                  placeholder={
                    kelasFilter
                      ? `Cari santri / kuitansi di ${kelasFilter}...`
                      : 'Pilih kelas dahulu atau cari NIS, nama, kuitansi...'
                  }
                  className="luxury-input py-2.5 pl-9 pr-4 text-sm"
                />
              </div>

              <select
                aria-label="Filter metode pembayaran"
                value={methodFilter}
                onChange={(e) => {
                  setMethodFilter(
                    e.target.value as 'semua' | MetodePembayaran
                  );
                  setPage(1);
                }}
                className="luxury-input w-full sm:w-44 px-3.5 py-2.5 text-xs font-semibold"
              >
                <option value="semua">Semua Metode</option>
                <option value="Tunai">Tunai</option>
                <option value="Transfer BSI">Transfer BSI</option>
                <option value="Virtual Account BSI">Virtual Account BSI</option>
              </select>

              <select
                aria-label="Filter status verifikasi"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(
                    e.target.value as 'semua' | StatusVerifikasi
                  );
                  setPage(1);
                }}
                className="luxury-input w-full sm:w-44 px-3.5 py-2.5 text-xs font-semibold"
              >
                <option value="semua">Semua Status</option>
                <option value="menunggu_verifikasi">Menunggu Verifikasi</option>
                <option value="sah">Sah</option>
                <option value="ditolak">Ditolak</option>
              </select>
            </div>
          </div>

          {/* Mobile Card View (< md) */}
          <div className="md:hidden divide-y divide-[#E5DCCB]/70 dark:divide-[#C6A66B]/15">
            {loading ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="luxury-skeleton h-24 rounded-xl" />
                ))}
              </div>
            ) : paginatedHistory.length === 0 ? (
              <EmptyState
                icon={ReceiptText}
                title="Belum ada riwayat pembayaran"
                description="Belum ada catatan pembayaran yang sesuai dengan filter atau kata kunci Anda."
              />
            ) : (
              paginatedHistory.map((p) => (
                <div
                  key={p.id}
                  onClick={() => setSelectedTx(p)}
                  className="p-4 space-y-2.5 cursor-pointer hover:bg-[#F2ECE0]/45 transition-colors dark:hover:bg-[#16473A]/35"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span
                        className={`mb-1 inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold ${statusBadgeStyle(
                          p.status_verifikasi
                        )}`}
                      >
                        {getStatusVerifikasiLabel(p.status_verifikasi)}
                      </span>
                      <p className="text-sm font-bold text-[#252822] dark:text-[#FFFDF8]">
                        {p.nama_santri}
                      </p>
                      <p className="text-xs text-[#5A5C52] tabular-nums dark:text-[#C9C2B0]">
                        {p.nomor_induk} · {p.kelas} · {p.nomor_kuitansi}
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-bold text-[#123D32] tabular-nums dark:text-[#C6A66B]">
                      {formatRupiah(Number(p.nominal))}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#252822] dark:text-[#FFFDF8]">
                        {p.jenis_pembayaran}
                      </p>
                      <p className="tabular-nums">
                        {p.metode_pembayaran} ·{' '}
                        {formatTanggalIndonesia(p.tanggal_bayar)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedTx(p);
                      }}
                      className="luxury-btn-outline inline-flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold"
                    >
                      <Eye className="h-3.5 w-3.5 text-[#C6A66B]" />
                      <span>Detail</span>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5DCCB] bg-[#F2ECE0]/80 text-[11px] font-bold uppercase tracking-wider text-[#123D32] dark:border-[#C6A66B]/20 dark:bg-[#0B261F] dark:text-[#C6A66B]">
                  <th className="px-5 py-3.5">Tanggal &amp; Kuitansi</th>
                  <th className="px-4 py-3.5">Santri</th>
                  <th className="px-4 py-3.5">Jenis &amp; Metode</th>
                  <th className="px-4 py-3.5 text-right">Nominal</th>
                  <th className="px-5 py-3.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DCCB]/70 dark:divide-[#C6A66B]/15">
                {loading ? (
                  <TableRowsSkeleton rows={5} columns={5} />
                ) : paginatedHistory.length === 0 ? (
                  <tr>
                    <td colSpan={5}>
                      <EmptyState
                        icon={ReceiptText}
                        title="Belum ada riwayat pembayaran"
                        description="Belum ada catatan pembayaran yang sesuai dengan filter atau kata kunci Anda."
                      />
                    </td>
                  </tr>
                ) : (
                  paginatedHistory.map((p) => (
                    <tr
                      key={p.id}
                      onClick={() => setSelectedTx(p)}
                      className="cursor-pointer hover:bg-[#F2ECE0]/45 transition-colors dark:hover:bg-[#16473A]/35"
                    >
                      <td className="px-5 py-3.5">
                        <p className="text-[#252822] tabular-nums dark:text-[#FFFDF8]">
                          {formatTanggalIndonesia(p.tanggal_bayar)}
                        </p>
                        <p className="text-xs text-[#5A5C52] tabular-nums dark:text-[#C9C2B0]">
                          {p.nomor_kuitansi}
                        </p>
                        <span
                          className={`mt-1 inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold ${statusBadgeStyle(
                            p.status_verifikasi
                          )}`}
                        >
                          {p.status_verifikasi === 'menunggu_verifikasi' && (
                            <Clock className="h-2.5 w-2.5" />
                          )}
                          {getStatusVerifikasiLabel(p.status_verifikasi)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-bold text-[#252822] dark:text-[#FFFDF8]">
                          {p.nama_santri}
                        </p>
                        <p className="text-xs text-[#5A5C52] tabular-nums dark:text-[#C9C2B0]">
                          {p.nomor_induk}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="text-[#252822] dark:text-[#E5DCCB]">
                          {p.jenis_pembayaran}
                        </p>
                        <p className="text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                          {p.metode_pembayaran} · {p.nama_petugas ?? '-'}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-right font-bold text-[#123D32] tabular-nums dark:text-[#C6A66B]">
                        {formatRupiah(Number(p.nominal))}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedTx(p);
                          }}
                          className="luxury-btn-outline inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                        >
                          <Eye className="h-3.5 w-3.5 text-[#C6A66B]" />
                          <span>Detail</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <DataPagination
            page={currentPage}
            pageSize={PAGE_SIZE}
            totalItems={filteredHistory.length}
            onPageChange={setPage}
          />
        </section>
      </div>

      {/* Modal Detail Transaksi & Kuitansi */}
      <ModalDrawer
        open={selectedTx !== null}
        onClose={() => setSelectedTx(null)}
        title="Detail Transaksi & Verifikasi Pembayaran"
        subtitle={
          selectedTx
            ? `Nomor Referensi / Kuitansi: ${selectedTx.nomor_kuitansi}`
            : undefined
        }
        variant="modal"
      >
        {selectedTx && (
          <div className="space-y-4 text-xs">
            <div
              className={`rounded-xl border p-4 text-[#FFFDF8] ${
                selectedTx.status_verifikasi === 'ditolak'
                  ? 'border-[#762F3B] bg-[#762F3B]'
                  : 'border-[#C6A66B]/55 bg-[#123D32]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#C6A66B]">
                  Status Verifikasi:{' '}
                  {getStatusVerifikasiLabel(selectedTx.status_verifikasi)}
                </span>
                <span className="font-bold text-[#E5DCCB] tabular-nums">
                  {selectedTx.nomor_kuitansi}
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold text-[#FFFDF8] tabular-nums">
                {formatRupiah(Number(selectedTx.nominal))}
              </p>
            </div>

            {selectedTx.status_verifikasi === 'ditolak' &&
              selectedTx.alasan_penolakan && (
                <div className="rounded-xl border border-[#762F3B]/40 bg-[#762F3B]/10 p-3 text-[#762F3B] dark:text-[#F0ABB6]">
                  <strong>Alasan Penolakan:</strong>{' '}
                  {selectedTx.alasan_penolakan}
                </div>
              )}

            <dl className="luxury-surface-soft grid grid-cols-1 gap-3 rounded-xl p-4 sm:grid-cols-2">
              <div>
                <dt className="text-[#5A5C52] dark:text-[#C9C2B0]">
                  Nama Santri
                </dt>
                <dd className="mt-0.5 font-bold text-[#252822] dark:text-[#FFFDF8]">
                  {selectedTx.nama_santri}
                </dd>
              </div>
              <div>
                <dt className="text-[#5A5C52] dark:text-[#C9C2B0]">
                  Nomor Induk &amp; Kelas
                </dt>
                <dd className="mt-0.5 font-bold tabular-nums text-[#252822] dark:text-[#FFFDF8]">
                  {selectedTx.nomor_induk} · {selectedTx.kelas}
                </dd>
              </div>
              <div>
                <dt className="text-[#5A5C52] dark:text-[#C9C2B0]">
                  Jenis Pembayaran
                </dt>
                <dd className="mt-0.5 font-semibold text-[#252822] dark:text-[#FFFDF8]">
                  {selectedTx.jenis_pembayaran}
                </dd>
              </div>
              <div>
                <dt className="text-[#5A5C52] dark:text-[#C9C2B0]">
                  Metode Pembayaran
                </dt>
                <dd className="mt-0.5 font-semibold text-[#252822] dark:text-[#FFFDF8]">
                  {selectedTx.metode_pembayaran}
                </dd>
              </div>
              <div>
                <dt className="text-[#5A5C52] dark:text-[#C9C2B0]">
                  Tanggal Bayar
                </dt>
                <dd className="mt-0.5 tabular-nums text-[#252822] dark:text-[#FFFDF8]">
                  {formatTanggalIndonesia(selectedTx.tanggal_bayar)}
                </dd>
              </div>
              <div>
                <dt className="text-[#5A5C52] dark:text-[#C9C2B0]">
                  Diajukan / Dicatat Oleh
                </dt>
                <dd className="mt-0.5 text-[#252822] dark:text-[#FFFDF8]">
                  {selectedTx.nama_petugas ?? '-'}
                </dd>
              </div>
              {selectedTx.catatan_wali && (
                <div className="sm:col-span-2">
                  <dt className="text-[#5A5C52] dark:text-[#C9C2B0]">
                    Catatan Wali Santri
                  </dt>
                  <dd className="mt-0.5 text-[#252822] dark:text-[#FFFDF8]">
                    {selectedTx.catatan_wali}
                  </dd>
                </div>
              )}
            </dl>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              {selectedTx.bukti_transfer && (
                <button
                  type="button"
                  onClick={() => void handleOpenProof(selectedTx)}
                  className="luxury-btn-outline inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-semibold"
                >
                  <FileImage className="h-3.5 w-3.5 text-[#C6A66B]" />
                  <span>Lihat Bukti Transfer</span>
                </button>
              )}

              {selectedTx.status_verifikasi === 'menunggu_verifikasi' && (
                <>
                  <button
                    type="button"
                    disabled={verifyingId === selectedTx.id}
                    onClick={() => void handleApprovePayment(selectedTx)}
                    className="luxury-btn-emerald inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-bold disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Setujui (Sahkan)</span>
                  </button>
                  <button
                    type="button"
                    disabled={verifyingId === selectedTx.id}
                    onClick={() => {
                      setRejectTarget(selectedTx);
                      setRejectReason('');
                      setRejectError('');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#762F3B]/50 bg-[#762F3B]/10 px-3.5 py-2 font-bold text-[#762F3B] hover:bg-[#762F3B]/20 dark:text-[#F0ABB6]"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    <span>Tolak</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => {
                  const id = selectedTx.santri_id;
                  setSelectedTx(null);
                  openSantriDetail(id);
                }}
                className="luxury-btn-outline inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-semibold"
              >
                <User className="h-3.5 w-3.5 text-[#C6A66B]" />
                <span>Profil Santri</span>
              </button>

              {selectedTx.status_verifikasi === 'sah' && (
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="luxury-btn-emerald inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-bold"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Cetak Kuitansi</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                className="luxury-btn-outline rounded-xl px-3.5 py-2 font-semibold"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </ModalDrawer>

      {/* Modal Kelola Rekening BSI */}
      <ModalDrawer
        open={bsiModalOpen}
        onClose={() => {
          if (!savingBsi) setBsiModalOpen(false);
        }}
        title="Pengaturan Rekening BSI Pondok"
        subtitle="Informasi ini ditampilkan langsung kepada seluruh Wali Santri saat melakukan Transfer BSI."
        variant="modal"
      >
        <form onSubmit={handleSaveBsiSettings} className="space-y-4 text-xs">
          {bsiError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#762F3B]/45 bg-[#762F3B]/10 p-3 text-[#762F3B] dark:text-[#F0ABB6]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{bsiError}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="bsi-nama-bank"
              className="mb-1.5 block font-semibold text-[#123D32] dark:text-[#E5DCCB]"
            >
              Nama Bank
            </label>
            <input
              id="bsi-nama-bank"
              type="text"
              required
              value={bsiNamaBank}
              onChange={(e) => setBsiNamaBank(e.target.value)}
              className="luxury-input px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label
              htmlFor="bsi-no-rek"
              className="mb-1.5 block font-semibold text-[#123D32] dark:text-[#E5DCCB]"
            >
              Nomor Rekening BSI
            </label>
            <input
              id="bsi-no-rek"
              type="text"
              required
              value={bsiNomorRekening}
              onChange={(e) => setBsiNomorRekening(e.target.value)}
              placeholder="Contoh: 7123456789"
              className="luxury-input px-3 py-2 text-sm font-bold tabular-nums"
            />
          </div>

          <div>
            <label
              htmlFor="bsi-atas-nama"
              className="mb-1.5 block font-semibold text-[#123D32] dark:text-[#E5DCCB]"
            >
              Atas Nama
            </label>
            <input
              id="bsi-atas-nama"
              type="text"
              required
              value={bsiAtasNama}
              onChange={(e) => setBsiAtasNama(e.target.value)}
              placeholder="Pondok Pesantren Ulumul Qur'an Putra"
              className="luxury-input px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label
              htmlFor="bsi-keterangan"
              className="mb-1.5 block font-semibold text-[#123D32] dark:text-[#E5DCCB]"
            >
              Instruksi / Keterangan Transfer
            </label>
            <textarea
              id="bsi-keterangan"
              rows={3}
              value={bsiKeterangan}
              onChange={(e) => setBsiKeterangan(e.target.value)}
              className="luxury-input px-3 py-2 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-[#E5DCCB] pt-3 dark:border-[#C6A66B]/20">
            <button
              type="button"
              disabled={savingBsi}
              onClick={() => setBsiModalOpen(false)}
              className="luxury-btn-outline rounded-xl px-4 py-2 font-bold"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingBsi}
              className="luxury-btn-emerald rounded-xl px-4 py-2 font-bold disabled:opacity-50"
            >
              {savingBsi ? 'Menyimpan...' : 'Simpan Rekening BSI'}
            </button>
          </div>
        </form>
      </ModalDrawer>

      {/* Modal Alasan Penolakan Pembayaran */}
      <ModalDrawer
        open={rejectTarget !== null}
        onClose={() => {
          if (!verifyingId) setRejectTarget(null);
        }}
        title="Tolak Pengajuan Pembayaran"
        subtitle={
          rejectTarget
            ? `${rejectTarget.nama_santri} · ${formatRupiah(Number(rejectTarget.nominal))}`
            : undefined
        }
        variant="modal"
      >
        <form onSubmit={handleConfirmReject} className="space-y-4 text-xs">
          {rejectError && (
            <div
              role="alert"
              className="rounded-xl border border-[#762F3B]/45 bg-[#762F3B]/10 p-3 text-[#762F3B] dark:text-[#F0ABB6]"
            >
              {rejectError}
            </div>
          )}

          <p className="text-[#5A5C52] dark:text-[#C9C2B0]">
            Pembayaran yang ditolak tidak akan dihitung sebagai pembayaran sah dan tidak akan mengurangi sisa tagihan santri.
          </p>

          <div>
            <label
              htmlFor="reject-reason-input"
              className="mb-1.5 block font-semibold text-[#123D32] dark:text-[#E5DCCB]"
            >
              Alasan Penolakan (Wajib)
            </label>
            <textarea
              id="reject-reason-input"
              rows={3}
              required
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Contoh: Foto bukti transfer terpotong / nominal pada mutasi rekening belum masuk."
              className="luxury-input px-3 py-2 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-[#E5DCCB] pt-3 dark:border-[#C6A66B]/20">
            <button
              type="button"
              disabled={Boolean(verifyingId)}
              onClick={() => setRejectTarget(null)}
              className="luxury-btn-outline rounded-xl px-4 py-2 font-bold"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={Boolean(verifyingId)}
              className="rounded-xl bg-[#762F3B] px-4 py-2 font-bold text-[#FFFDF8] hover:bg-[#5E242E] disabled:opacity-50"
            >
              {verifyingId ? 'Memproses...' : 'Konfirmasi Penolakan'}
            </button>
          </div>
        </form>
      </ModalDrawer>

      {/* Modal Pratinjau Bukti Transfer */}
      <ModalDrawer
        open={proofTx !== null}
        onClose={() => setProofTx(null)}
        title="Pemeriksaan Bukti Transfer"
        subtitle={
          proofTx
            ? `${proofTx.nama_santri} · ${proofTx.nomor_kuitansi} · ${formatRupiah(Number(proofTx.nominal))}`
            : undefined
        }
        variant="modal"
      >
        <div className="space-y-4 text-xs">
          {proofLoading && <div className="luxury-skeleton h-52 rounded-xl" />}
          {proofError && (
            <div className="rounded-xl border border-[#762F3B]/45 bg-[#762F3B]/10 p-3 text-[#762F3B] dark:text-[#F0ABB6]">
              {proofError}
            </div>
          )}
          {proofUrl &&
            (proofTx?.bukti_transfer?.toLowerCase().endsWith('.pdf') ? (
              <iframe
                src={proofUrl}
                title="Bukti transfer PDF"
                className="h-96 w-full rounded-xl border border-[#E5DCCB]"
              />
            ) : (
              <img
                src={proofUrl}
                alt="Bukti transfer santri"
                className="max-h-[420px] w-full rounded-xl border border-[#E5DCCB] object-contain bg-[#F2ECE0]/40 dark:bg-[#0B261F]"
              />
            ))}
          <div className="flex flex-wrap justify-end gap-2 border-t border-[#E5DCCB] pt-3 dark:border-[#C6A66B]/20">
            {proofTx?.status_verifikasi === 'menunggu_verifikasi' && (
              <>
                <button
                  type="button"
                  disabled={verifyingId === proofTx.id}
                  onClick={() => {
                    const target = proofTx;
                    setProofTx(null);
                    void handleApprovePayment(target);
                  }}
                  className="luxury-btn-emerald inline-flex items-center gap-1 rounded-xl px-3.5 py-2 font-bold"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Setujui Pembayaran</span>
                </button>
                <button
                  type="button"
                  disabled={verifyingId === proofTx.id}
                  onClick={() => {
                    const target = proofTx;
                    setProofTx(null);
                    setRejectTarget(target);
                    setRejectReason('');
                    setRejectError('');
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#762F3B]/50 bg-[#762F3B]/10 px-3.5 py-2 font-bold text-[#762F3B] dark:text-[#F0ABB6]"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  <span>Tolak</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setProofTx(null)}
              className="luxury-btn-outline rounded-xl px-4 py-2 font-bold"
            >
              Tutup
            </button>
          </div>
        </div>
      </ModalDrawer>
    </div>
  );
}
