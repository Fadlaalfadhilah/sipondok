import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Printer,
  ReceiptText,
  Search,
  User,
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
  SantriRow,
  TunggakanRow,
} from '../../types/sipondok';
import {
  extractSortedKelasOptions,
  formatRupiah,
  formatTanggalIndonesia,
} from '../../utils/sipondokLogic';

const JENIS_LIST = [
  'Pembayaran 4 Bulanan',
  'Daftar Ulang Tahunan',
  'Kegiatan Panggung',
  'Ujian',
  'Lainnya',
];

const PAGE_SIZE = 6;

export function PembayaranPage() {
  const {
    listSantri,
    listPembayaran,
    listTunggakan,
    createPembayaran,
    openSantriDetail,
    routeIntent,
    clearRouteIntent,
  } = useSipondokData();
  const { showToast } = useToast();

  const [daftarSantri, setDaftarSantri] = useState<SantriRow[]>([]);
  const [daftarPembayaran, setDaftarPembayaran] = useState<PembayaranRow[]>([]);
  const [daftarTunggakan, setDaftarTunggakan] = useState<TunggakanRow[]>([]);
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
  const [page, setPage] = useState(1);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [lastReceipt, setLastReceipt] = useState<PembayaranRow | null>(null);
  const [selectedTx, setSelectedTx] = useState<PembayaranRow | null>(null);

  async function loadAll(qVal = historyQuery) {
    setLoading(true);
    setLoadError('');
    try {
      const [sRows, pRows, tRows] = await Promise.all([
        listSantri('', ''),
        listPembayaran(qVal),
        listTunggakan(),
      ]);
      setDaftarSantri(sRows);
      setDaftarPembayaran(pRows);
      setDaftarTunggakan(tRows);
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
    return matchKelas && matchMethod;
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

    const parsedNominal = Number(nominalInput.replace(/\D/g, ''));
    if (!Number.isFinite(parsedNominal) || parsedNominal <= 0) {
      setErrorMsg('Masukkan nominal pembayaran yang valid (> Rp0).');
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
                    onChange={(e) => setNominalInput(e.target.value)}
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

              <button
                type="submit"
                disabled={submitting || !selectedSantriId}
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
                Menampilkan seluruh pembayaran tersimpan beserta nomor kuitansi resmi.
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
                className="luxury-input w-full sm:w-44 px-3.5 py-2.5 text-xs font-semibold"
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
                className="luxury-input w-full sm:w-48 px-3.5 py-2.5 text-xs font-semibold"
              >
                <option value="semua">Semua Metode</option>
                <option value="Tunai">Tunai</option>
                <option value="Virtual Account BSI">Virtual Account BSI</option>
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
                      <span>Kuitansi</span>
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
                          <span>Kuitansi</span>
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

      <ModalDrawer
        open={selectedTx !== null}
        onClose={() => setSelectedTx(null)}
        title="Detail Transaksi & Kuitansi Pembayaran"
        subtitle={
          selectedTx
            ? `Nomor Kuitansi: ${selectedTx.nomor_kuitansi}`
            : undefined
        }
        variant="modal"
      >
        {selectedTx && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-[#C6A66B]/55 bg-[#123D32] p-4 text-[#FFFDF8]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#C6A66B]">
                  Status Verifikasi: Sah
                </span>
                <span className="font-bold text-[#E5DCCB] tabular-nums">
                  {selectedTx.nomor_kuitansi}
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold text-[#FFFDF8] tabular-nums">
                {formatRupiah(Number(selectedTx.nominal))}
              </p>
            </div>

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
                  Petugas Pencatat
                </dt>
                <dd className="mt-0.5 text-[#252822] dark:text-[#FFFDF8]">
                  {selectedTx.nama_petugas ?? '-'}
                </dd>
              </div>
            </dl>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                className="luxury-btn-outline rounded-xl px-3.5 py-2 font-semibold"
              >
                Tutup
              </button>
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
              <button
                type="button"
                onClick={() => window.print()}
                className="luxury-btn-emerald inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-bold"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Cetak Kuitansi</span>
              </button>
            </div>
          </div>
        )}
      </ModalDrawer>
    </div>
  );
}
