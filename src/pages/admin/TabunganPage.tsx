import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Eye,
  Search,
  Wallet,
} from 'lucide-react';
import { DataPagination } from '../../components/ui/DataPagination';
import { EmptyState } from '../../components/ui/EmptyState';
import { TableRowsSkeleton } from '../../components/ui/LoadingSkeleton';
import { ModalDrawer } from '../../components/ui/ModalDrawer';
import { useToast } from '../../components/ui/ToastProvider';
import { useSipondokData } from '../../context/SipondokDataContext';
import type {
  JenisTransaksiTabungan,
  TabunganSummaryRow,
  TabunganTxRow,
} from '../../types/sipondok';
import {
  calculateNewSavingsBalance,
  formatRupiah,
  formatTanggalIndonesia,
} from '../../utils/sipondokLogic';

const PAGE_SIZE = 5;

export function TabunganPage() {
  const {
    listTabungan,
    getTabunganRiwayat,
    createTabunganTransaksi,
    openSantriDetail,
    routeIntent,
    clearRouteIntent,
  } = useSipondokData();
  const { showToast } = useToast();

  const [query, setQuery] = useState('');
  const [daftarTabungan, setDaftarTabungan] = useState<TabunganSummaryRow[]>([]);
  const [selectedSantriId, setSelectedSantriId] = useState<number | null>(null);
  const [riwayatSantri, setRiwayatSantri] = useState<TabunganTxRow[]>([]);
  const [jenisFilter, setJenisFilter] = useState<
    'semua' | JenisTransaksiTabungan
  >('semua');
  const [selectedTx, setSelectedTx] = useState<TabunganTxRow | null>(null);
  const [historyPage, setHistoryPage] = useState(1);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [jenisTransaksi, setJenisTransaksi] =
    useState<JenisTransaksiTabungan>('setoran');
  const [nominalInput, setNominalInput] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  async function loadSummary(qVal = query) {
    setLoadingList(true);
    setLoadError('');
    try {
      const rows = await listTabungan(qVal);
      setDaftarTabungan(rows);
      if (rows.length > 0 && selectedSantriId === null) {
        setSelectedSantriId(rows[0].id);
      }
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Gagal memuat saldo tabungan santri.'
      );
    } finally {
      setLoadingList(false);
    }
  }

  async function loadHistory(santriId: number) {
    setLoadingHistory(true);
    try {
      const rows = await getTabunganRiwayat(santriId);
      setRiwayatSantri(rows);
      setHistoryPage(1);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal memuat riwayat transaksi tabungan.'
      );
    } finally {
      setLoadingHistory(false);
    }
  }

  useEffect(() => {
    void loadSummary('');
  }, []);

  useEffect(() => {
    if (!routeIntent?.santriId) return;
    setSelectedSantriId(routeIntent.santriId);
    setErrorMsg('');
    clearRouteIntent();
  }, [routeIntent, clearRouteIntent]);

  useEffect(() => {
    if (selectedSantriId !== null) {
      setHistoryPage(1);
      void loadHistory(selectedSantriId);
    } else {
      setRiwayatSantri([]);
    }
  }, [selectedSantriId]);

  const selectedRow =
    daftarTabungan.find((s) => s.id === selectedSantriId) ?? null;
  const saldoSaatIni = Number(selectedRow?.saldo_ledger ?? 0);

  const filteredHistory = riwayatSantri.filter(
    (tx) => jenisFilter === 'semua' || tx.jenis_transaksi === jenisFilter
  );

  const totalPages = Math.max(1, Math.ceil(filteredHistory.length / PAGE_SIZE));
  const currentPage = Math.min(historyPage, totalPages);
  const paginatedHistory = filteredHistory.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg('');

    if (!selectedRow) {
      setErrorMsg('Pilih santri terlebih dahulu.');
      return;
    }

    const parsedNominal = Number(nominalInput.replace(/\D/g, ''));
    const preview = calculateNewSavingsBalance(
      saldoSaatIni,
      jenisTransaksi,
      parsedNominal
    );
    if (!preview.ok) {
      setErrorMsg(preview.error ?? 'Transaksi tidak valid.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await createTabunganTransaksi({
        santri_id: selectedRow.id,
        jenis_transaksi: jenisTransaksi,
        nominal: parsedNominal,
        keterangan: keterangan.trim() || undefined,
      });

      setNominalInput('');
      setKeterangan('');
      const label = jenisTransaksi === 'setoran' ? 'Setoran' : 'Penarikan';
      showToast({
        variant: 'success',
        title: `${label} Tabungan Tersimpan`,
        message: `${selectedRow.nama_santri} · Saldo terbaru ${formatRupiah(Number(res.saldo_baru))}.`,
      });
      await Promise.all([loadSummary(query), loadHistory(selectedRow.id)]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan transaksi tabungan.'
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
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Panel Pencarian Cepat Saldo */}
        <section className="xl:col-span-5 min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white self-start dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-200 p-4 sm:p-5 space-y-3 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Cari Saldo Tabungan Santri
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Saldo dihitung konsisten dari ledger mutasi setoran dan penarikan santri.
              </p>
            </div>

            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <label htmlFor="cari-tabungan" className="sr-only">
                Cari nomor induk atau nama santri
              </label>
              <input
                id="cari-tabungan"
                type="text"
                value={query}
                onChange={(e) => {
                  const val = e.target.value;
                  setQuery(val);
                  void loadSummary(val);
                }}
                placeholder="Cari No. Induk atau Nama Santri..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-2.5 pl-9 pr-4 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto dark:divide-slate-800">
            {loadingList ? (
              <div className="p-5 space-y-3 animate-pulse">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-12 rounded-lg bg-slate-100 dark:bg-slate-800"
                  />
                ))}
              </div>
            ) : daftarTabungan.length === 0 ? (
              <EmptyState
                icon={Wallet}
                title="Santri tidak ditemukan"
                description="Coba masukkan Nomor Induk atau nama santri yang lain."
              />
            ) : (
              daftarTabungan.map((s) => {
                const active = s.id === selectedSantriId;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setSelectedSantriId(s.id);
                      setErrorMsg('');
                    }}
                    className={`flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors ${
                      active
                        ? 'bg-emerald-50/90 dark:bg-emerald-950/40'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-medium truncate ${
                          active
                            ? 'text-emerald-950 dark:text-emerald-300'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {s.nama_santri}
                      </p>
                      <p className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        {s.nomor_induk} · {s.kelas}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono text-sm font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                        {formatRupiah(Number(s.saldo_ledger))}
                      </p>
                      {s.terakhir_transaksi && (
                        <p className="text-xs text-slate-400 tabular-nums">
                          {formatTanggalIndonesia(s.terakhir_transaksi)}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Panel Catat Transaksi & Riwayat */}
        <section className="xl:col-span-7 min-w-0 space-y-6">
          {!selectedRow ? (
            <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <EmptyState
                icon={Wallet}
                title="Pilih Rekening Tabungan Santri"
                description="Pilih nama santri di panel sebelah kiri untuk mencatat setoran, penarikan, atau melihat mutasi tabungan."
              />
            </div>
          ) : (
            <>
              <div className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Rekening Tabungan Santri Terpilih
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                        {selectedRow.nama_santri} ·{' '}
                        <span className="font-mono text-sm text-emerald-700 dark:text-emerald-400">
                          {selectedRow.nomor_induk}
                        </span>
                      </h2>
                      <button
                        type="button"
                        onClick={() => openSantriDetail(selectedRow.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <Eye className="h-3 w-3" />
                        <span>Profil</span>
                      </button>
                    </div>
                  </div>

                  <div className="w-full sm:w-auto rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-left sm:text-right dark:border-emerald-800/60 dark:bg-emerald-950/40">
                    <p className="flex items-center justify-start sm:justify-end gap-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-300">
                      <Wallet className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Saldo Ledger Saat Ini</span>
                    </p>
                    <p className="mt-0.5 font-mono text-xl font-semibold text-emerald-950 tabular-nums dark:text-emerald-200">
                      {formatRupiah(saldoSaatIni)}
                    </p>
                  </div>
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

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <span className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300">
                        Jenis Transaksi
                      </span>
                      <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                        {(
                          [
                            { id: 'setoran', label: 'Setoran' },
                            { id: 'penarikan', label: 'Penarikan' },
                          ] as const
                        ).map((jenis) => (
                          <button
                            key={jenis.id}
                            type="button"
                            onClick={() => setJenisTransaksi(jenis.id)}
                            className={`rounded-md py-2 text-xs font-medium transition-colors ${
                              jenisTransaksi === jenis.id
                                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                            }`}
                          >
                            {jenis.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="tab-nominal"
                        className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                      >
                        Nominal (Rp)
                      </label>
                      <input
                        id="tab-nominal"
                        type="text"
                        inputMode="numeric"
                        value={nominalInput}
                        onChange={(e) => setNominalInput(e.target.value)}
                        placeholder="Contoh: 50000"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="tab-catatan"
                      className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                    >
                      Keterangan Singkat (Opsional)
                    </label>
                    <input
                      id="tab-catatan"
                      type="text"
                      value={keterangan}
                      onChange={(e) => setKeterangan(e.target.value)}
                      placeholder="Contoh: Uang jajan istirahat pagi"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center justify-center rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50 transition-colors"
                    >
                      {submitting
                        ? 'Menyimpan Transaksi...'
                        : 'Simpan Transaksi Tabungan'}
                    </button>
                  </div>
                </form>
              </div>

              <div className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-col gap-3 border-b border-slate-200 px-4 sm:px-5 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Riwayat Transaksi Tabungan
                  </h3>

                  <div className="flex flex-wrap sm:inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 w-full sm:w-auto dark:bg-slate-800">
                    {(
                      [
                        { id: 'semua', label: 'Semua' },
                        { id: 'setoran', label: 'Setoran' },
                        { id: 'penarikan', label: 'Penarikan' },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setJenisFilter(item.id);
                          setHistoryPage(1);
                        }}
                        className={`flex-1 sm:flex-initial rounded-md px-3 py-1.5 text-center text-xs font-medium transition-colors ${
                          jenisFilter === item.id
                            ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Mobile Card View (< md) */}
                <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                  {loadingHistory ? (
                    <div className="p-4 space-y-3 animate-pulse">
                      {[1, 2, 3].map((i) => (
                        <div
                          key={i}
                          className="h-20 rounded-lg bg-slate-100 dark:bg-slate-800"
                        />
                      ))}
                    </div>
                  ) : paginatedHistory.length === 0 ? (
                    <EmptyState
                      icon={Wallet}
                      title="Belum ada transaksi tabungan"
                      description={
                        jenisFilter === 'semua'
                          ? 'Catat setoran awal atau penarikan uang saku santri melalui formulir di atas.'
                          : `Belum ada transaksi ${jenisFilter} untuk santri ini.`
                      }
                    />
                  ) : (
                    paginatedHistory.map((tx) => (
                      <div key={tx.id} className="p-4 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span
                              className={`inline-flex items-center gap-1 text-xs font-semibold ${
                                tx.jenis_transaksi === 'setoran'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              {tx.jenis_transaksi === 'setoran' ? (
                                <ArrowDownLeft className="h-3.5 w-3.5 shrink-0" />
                              ) : (
                                <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                              )}
                              {tx.jenis_transaksi === 'setoran'
                                ? 'Setoran'
                                : 'Penarikan'}
                            </span>
                            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                              {tx.keterangan || '-'}
                              {tx.nama_petugas ? ` · ${tx.nama_petugas}` : ''}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                              {tx.jenis_transaksi === 'setoran' ? '+' : '-'}
                              {formatRupiah(Number(tx.nominal))}
                            </p>
                            <p className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                              Saldo {formatRupiah(Number(tx.saldo_baru))}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="tabular-nums">
                            {formatTanggalIndonesia(tx.tanggal_transaksi)}
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedTx(tx)}
                            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            <Eye className="h-3.5 w-3.5" />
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
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                        <th className="px-5 py-3">Tanggal</th>
                        <th className="px-4 py-3">Jenis &amp; Keterangan</th>
                        <th className="px-4 py-3 text-right">Nominal</th>
                        <th className="px-4 py-3 text-right">Saldo Baru</th>
                        <th className="px-5 py-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {loadingHistory ? (
                        <TableRowsSkeleton rows={4} columns={5} />
                      ) : paginatedHistory.length === 0 ? (
                        <tr>
                          <td colSpan={5}>
                            <EmptyState
                              icon={Wallet}
                              title="Belum ada transaksi tabungan"
                              description={
                                jenisFilter === 'semua'
                                  ? 'Catat setoran awal atau penarikan uang saku santri melalui formulir di atas.'
                                  : `Belum ada transaksi ${jenisFilter} untuk santri ini.`
                              }
                            />
                          </td>
                        </tr>
                      ) : (
                        paginatedHistory.map((tx) => (
                          <tr
                            key={tx.id}
                            className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                          >
                            <td className="px-5 py-3 text-xs text-slate-600 tabular-nums whitespace-nowrap dark:text-slate-400">
                              {formatTanggalIndonesia(tx.tanggal_transaksi)}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex items-center gap-1 text-xs font-medium ${
                                  tx.jenis_transaksi === 'setoran'
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-amber-700 dark:text-amber-400'
                                }`}
                              >
                                {tx.jenis_transaksi === 'setoran' ? (
                                  <ArrowDownLeft className="h-3.5 w-3.5" />
                                ) : (
                                  <ArrowUpRight className="h-3.5 w-3.5" />
                                )}
                                {tx.jenis_transaksi === 'setoran'
                                  ? 'Setoran'
                                  : 'Penarikan'}
                              </span>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {tx.keterangan || '-'}
                                {tx.nama_petugas ? ` · ${tx.nama_petugas}` : ''}
                              </p>
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-medium tabular-nums text-slate-800 dark:text-slate-200">
                              {tx.jenis_transaksi === 'setoran' ? '+' : '-'}
                              {formatRupiah(Number(tx.nominal))}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                              {formatRupiah(Number(tx.saldo_baru))}
                            </td>
                            <td className="px-5 py-3 text-right">
                              <button
                                type="button"
                                onClick={() => setSelectedTx(tx)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
                              >
                                <Eye className="h-3.5 w-3.5" />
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
                  onPageChange={setHistoryPage}
                />
              </div>
            </>
          )}
        </section>
      </div>

      <ModalDrawer
        open={selectedTx !== null}
        onClose={() => setSelectedTx(null)}
        title="Detail Mutasi Tabungan"
        subtitle={
          selectedRow
            ? `${selectedRow.nama_santri} (${selectedRow.nomor_induk})`
            : undefined
        }
        variant="modal"
      >
        {selectedTx && (
          <div className="space-y-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/60">
              <div className="flex items-center justify-between">
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                    selectedTx.jenis_transaksi === 'setoran'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {selectedTx.jenis_transaksi === 'setoran' ? (
                    <ArrowDownLeft className="h-4 w-4" />
                  ) : (
                    <ArrowUpRight className="h-4 w-4" />
                  )}
                  {selectedTx.jenis_transaksi === 'setoran'
                    ? 'Setoran Tabungan'
                    : 'Penarikan Tabungan'}
                </span>
                <span className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                  {formatTanggalIndonesia(selectedTx.tanggal_transaksi)}
                </span>
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
                {selectedTx.jenis_transaksi === 'setoran' ? '+' : '-'}
                {formatRupiah(Number(selectedTx.nominal))}
              </p>
            </div>

            <dl className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500 dark:text-slate-400">
                  Saldo Sebelumnya
                </dt>
                <dd className="font-mono font-medium text-slate-800 tabular-nums dark:text-slate-200">
                  {formatRupiah(Number(selectedTx.saldo_sebelumnya))}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500 dark:text-slate-400">
                  Saldo Setelah Mutasi
                </dt>
                <dd className="font-mono font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                  {formatRupiah(Number(selectedTx.saldo_baru))}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500 dark:text-slate-400">
                  Keterangan
                </dt>
                <dd className="text-right font-medium text-slate-900 dark:text-slate-100">
                  {selectedTx.keterangan || '-'}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500 dark:text-slate-400">
                  Petugas Pencatat
                </dt>
                <dd className="font-medium text-slate-900 dark:text-slate-100">
                  {selectedTx.nama_petugas || 'Staf Administrasi'}
                </dd>
              </div>
            </dl>

            <div className="flex justify-end border-t border-slate-200 pt-4 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 transition-colors"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </ModalDrawer>
    </div>
  );
}
