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
import { useToast } from '../../components/ui/ToastProvider';
import { useSipondokData } from '../../context/SipondokDataContext';
import type {
  MetodePembayaran,
  PembayaranRow,
  SantriRow,
  TunggakanRow,
} from '../../types/sipondok';
import { formatRupiah, formatTanggalIndonesia } from '../../utils/sipondokLogic';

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
      if (!selectedSantriId && sRows.length > 0 && !routeIntent?.santriId) {
        setSelectedSantriId(String(sRows[0].id));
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

  const filteredHistory = daftarPembayaran.filter(
    (p) => methodFilter === 'semua' || p.metode_pembayaran === methodFilter
  );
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
    <div className="space-y-6">
      {loadError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
        >
          {loadError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Form Catat Pembayaran (DB Transaction) */}
        <section className="xl:col-span-5 min-w-0 space-y-5">
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-200 pb-4 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Catat &amp; Sahkan Pembayaran
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Pembayaran dan pembaruan sisa tunggakan diproses atomik dalam satu transaksi aman.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              {errorMsg && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="pay-santri"
                  className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                >
                  Pilih Santri (Nomor Induk · Nama)
                </label>
                <select
                  id="pay-santri"
                  value={selectedSantriId}
                  onChange={(e) => {
                    setSelectedSantriId(e.target.value);
                    setSelectedTunggakanId('');
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  {daftarSantri.length === 0 && (
                    <option value="">— Belum ada data santri —</option>
                  )}
                  {daftarSantri.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nomor_induk} — {s.nama_santri} ({s.kelas})
                    </option>
                  ))}
                </select>
              </div>

              {selectedSantri && (
                <div>
                  <label
                    htmlFor="pay-tunggakan"
                    className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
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
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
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
                    className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                  >
                    Jenis Pembayaran
                  </label>
                  <select
                    id="pay-jenis"
                    value={jenisPembayaran}
                    onChange={(e) => setJenisPembayaran(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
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
                    className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                  >
                    Metode Pembayaran
                  </label>
                  <select
                    id="pay-metode"
                    value={metodePembayaran}
                    onChange={(e) =>
                      setMetodePembayaran(e.target.value as MetodePembayaran)
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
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
                    className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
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
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="pay-tanggal"
                    className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                  >
                    Tanggal Bayar
                  </label>
                  <input
                    id="pay-tanggal"
                    type="date"
                    value={tanggalBayar}
                    onChange={(e) => setTanggalBayar(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || !selectedSantriId}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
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
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 sm:p-5 dark:border-emerald-800/60 dark:bg-emerald-950/30">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-300">
                  <ReceiptText className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                  <h3 className="text-sm font-semibold">
                    Kuitansi Pembayaran Sah
                  </h3>
                </div>
                <span className="font-mono text-xs text-emerald-800 dark:text-emerald-300">
                  {lastReceipt.nomor_kuitansi}
                </span>
              </div>
              <dl className="mt-3 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                <div className="flex justify-between gap-3">
                  <dt className="shrink-0">Santri</dt>
                  <dd className="text-right font-medium text-slate-900 dark:text-slate-100">
                    {lastReceipt.nama_santri} ({lastReceipt.nomor_induk})
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="shrink-0">Jenis &amp; Metode</dt>
                  <dd className="text-right font-medium text-slate-900 dark:text-slate-100">
                    {lastReceipt.jenis_pembayaran} ·{' '}
                    {lastReceipt.metode_pembayaran}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="shrink-0">Nominal Disahkan</dt>
                  <dd className="text-right font-mono font-semibold text-emerald-800 tabular-nums dark:text-emerald-400">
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
                className="mt-4 inline-flex items-center gap-1.5 rounded-md border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-900 hover:bg-emerald-50 dark:border-emerald-700 dark:bg-slate-900 dark:text-emerald-300 dark:hover:bg-slate-800"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Cetak Kuitansi</span>
              </button>
            </div>
          )}
        </section>

        {/* Riwayat Pembayaran */}
        <section className="xl:col-span-7 min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white self-start dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-200 p-4 sm:p-5 space-y-3 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Riwayat Pembayaran &amp; Verifikasi Klaim
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Menampilkan seluruh pembayaran tersimpan beserta nomor kuitansi resmi.
              </p>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1 min-w-0">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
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
                  placeholder="Cari nomor induk, nama santri, atau nomor kuitansi..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-2.5 pl-9 pr-4 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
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
                className="w-full sm:w-auto rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <option value="semua">Semua Metode</option>
                <option value="Tunai">Tunai</option>
                <option value="Virtual Account BSI">Virtual Account BSI</option>
              </select>
            </div>
          </div>

          {/* Mobile Card View (< md) */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
            {loading ? (
              <div className="p-4 space-y-3 animate-pulse">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-24 rounded-lg bg-slate-100 dark:bg-slate-800"
                  />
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
                  className="p-4 space-y-2.5 cursor-pointer active:bg-slate-50 dark:active:bg-slate-800/40"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {p.nama_santri}
                      </p>
                      <p className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        {p.nomor_induk} · {p.nomor_kuitansi}
                      </p>
                    </div>
                    <p className="shrink-0 font-mono text-sm font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                      {formatRupiah(Number(p.nominal))}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-800 dark:text-slate-200">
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
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Eye className="h-3.5 w-3.5" />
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
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                  <th className="px-5 py-3">Tanggal &amp; Kuitansi</th>
                  <th className="px-4 py-3">Santri</th>
                  <th className="px-4 py-3">Jenis &amp; Metode</th>
                  <th className="px-4 py-3 text-right">Nominal</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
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
                      className="cursor-pointer hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-5 py-3">
                        <p className="text-slate-900 tabular-nums dark:text-slate-100">
                          {formatTanggalIndonesia(p.tanggal_bayar)}
                        </p>
                        <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                          {p.nomor_kuitansi}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {p.nama_santri}
                        </p>
                        <p className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                          {p.nomor_induk}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-slate-800 dark:text-slate-200">
                          {p.jenis_pembayaran}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {p.metode_pembayaran} · {p.nama_petugas ?? '-'}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                        {formatRupiah(Number(p.nominal))}
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedTx(p);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <Eye className="h-3.5 w-3.5" />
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
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-800/60 dark:bg-emerald-950/30">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-emerald-800 dark:text-emerald-300">
                  Status Verifikasi: Sah
                </span>
                <span className="font-mono font-semibold text-emerald-900 dark:text-emerald-200">
                  {selectedTx.nomor_kuitansi}
                </span>
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-emerald-900 tabular-nums dark:text-white">
                {formatRupiah(Number(selectedTx.nominal))}
              </p>
            </div>

            <dl className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-2 dark:border-slate-800">
              <div>
                <dt className="text-slate-500 dark:text-slate-400">
                  Nama Santri
                </dt>
                <dd className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                  {selectedTx.nama_santri}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">
                  Nomor Induk &amp; Kelas
                </dt>
                <dd className="mt-0.5 font-mono text-slate-900 dark:text-slate-100">
                  {selectedTx.nomor_induk} · {selectedTx.kelas}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">
                  Jenis Pembayaran
                </dt>
                <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                  {selectedTx.jenis_pembayaran}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">
                  Metode Pembayaran
                </dt>
                <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                  {selectedTx.metode_pembayaran}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">
                  Tanggal Bayar
                </dt>
                <dd className="mt-0.5 tabular-nums text-slate-900 dark:text-slate-100">
                  {formatTanggalIndonesia(selectedTx.tanggal_bayar)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 dark:text-slate-400">
                  Petugas Pencatat
                </dt>
                <dd className="mt-0.5 text-slate-900 dark:text-slate-100">
                  {selectedTx.nama_petugas ?? '-'}
                </dd>
              </div>
            </dl>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                className="rounded-lg border border-slate-200 px-3.5 py-2 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <User className="h-3.5 w-3.5" />
                <span>Profil Santri</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 font-medium text-white hover:bg-emerald-800"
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
