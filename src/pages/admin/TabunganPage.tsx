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
  extractSortedKelasOptions,
  filterSantriByKelasAndQuery,
  formatRupiah,
  formatTanggalIndonesia,
  groupSantriByKelas,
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
  const [kelasFilter, setKelasFilter] = useState('');
  const [allKelasOptions, setAllKelasOptions] = useState<string[]>([]);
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
      if (!qVal.trim()) {
        setAllKelasOptions(extractSortedKelasOptions(rows));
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
    const targetRow = daftarTabungan.find((r) => r.id === routeIntent.santriId);
    if (targetRow?.kelas) {
      setKelasFilter(targetRow.kelas);
    }
    setErrorMsg('');
    clearRouteIntent();
  }, [routeIntent, daftarTabungan, clearRouteIntent]);

  useEffect(() => {
    if (selectedSantriId !== null) {
      setHistoryPage(1);
      void loadHistory(selectedSantriId);
    } else {
      setRiwayatSantri([]);
    }
  }, [selectedSantriId]);

  const kelasOptions =
    allKelasOptions.length > 0
      ? allKelasOptions
      : extractSortedKelasOptions(daftarTabungan);
  const filteredByClass = filterSantriByKelasAndQuery(
    daftarTabungan,
    kelasFilter,
    ''
  );
  const groupedClasses = groupSantriByKelas(filteredByClass);
  const showingClassDirectory = !kelasFilter && !query.trim();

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
        {/* Panel Pencarian Cepat Saldo */}
        <section className="luxury-card xl:col-span-5 min-w-0 overflow-hidden rounded-2xl self-start">
          <div className="border-b border-[#E5DCCB] p-4 sm:p-6 space-y-3 dark:border-[#C6A66B]/20">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#C6A66B]">
                Rekening Uang Saku
              </p>
              <h2 className="mt-0.5 text-base font-bold text-[#123D32] dark:text-[#FFFDF8]">
                Cari Saldo Tabungan Santri
              </h2>
              <p className="mt-0.5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                Saldo dihitung konsisten dari ledger mutasi setoran dan penarikan santri.
              </p>
            </div>

            <div>
              <label
                htmlFor="tabungan-kelas"
                className="block text-xs font-semibold text-[#123D32] mb-1 dark:text-[#E5DCCB]"
              >
                1. Pilih Kelas Santri
              </label>
              <select
                id="tabungan-kelas"
                value={kelasFilter}
                onChange={(e) => {
                  setKelasFilter(e.target.value);
                  setSelectedSantriId(null);
                  setErrorMsg('');
                }}
                className="luxury-input px-3.5 py-2 text-xs font-semibold"
              >
                <option value="">
                  — Pilih Kelas Dahulu (Dikelompokkan per Kelas) —
                </option>
                {kelasOptions.map((kls) => (
                  <option key={kls} value={kls}>
                    {kls}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#C6A66B]"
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
                placeholder={
                  kelasFilter
                    ? `2. Cari nama / NIS di ${kelasFilter}...`
                    : 'Atau ketik No. Induk / Nama Santri...'
                }
                className="luxury-input py-2.5 pl-9 pr-4 text-sm"
              />
            </div>
          </div>

          <div className="divide-y divide-[#E5DCCB]/70 max-h-[540px] overflow-y-auto dark:divide-[#C6A66B]/15">
            {loadingList ? (
              <div className="p-5 space-y-3">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="luxury-skeleton h-14 rounded-xl" />
                ))}
              </div>
            ) : filteredByClass.length === 0 ? (
              <EmptyState
                icon={Wallet}
                title="Santri tidak ditemukan"
                description="Pilih kelas lain atau ubah kata kunci pencarian santri."
              />
            ) : showingClassDirectory ? (
              groupedClasses.map((group) => {
                const totalSaldoKelas = group.items.reduce(
                  (sum, item) => sum + Number(item.saldo_ledger),
                  0
                );
                return (
                  <button
                    key={group.kelas}
                    type="button"
                    onClick={() => {
                      setKelasFilter(group.kelas);
                      setErrorMsg('');
                    }}
                    className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left hover:bg-secondary/60 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#123D32] dark:text-[#FFFDF8]">
                        {group.kelas}
                      </p>
                      <p className="text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                        {group.items.length} santri · Klik untuk melihat daftar santri
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-bold text-[#C6A66B] tabular-nums">
                        {formatRupiah(totalSaldoKelas)}
                      </p>
                      <span className="text-[11px] font-semibold text-[#123D32] dark:text-[#C6A66B]">
                        Buka Kelas →
                      </span>
                    </div>
                  </button>
                );
              })
            ) : (
              groupedClasses.map((group) => (
                <div key={group.kelas}>
                  <div className="sticky top-0 z-10 flex items-center justify-between border-y border-[#E5DCCB]/80 bg-[#F2ECE0]/95 px-5 py-2 text-[11px] font-bold uppercase tracking-wider text-[#123D32] backdrop-blur-xs dark:border-[#C6A66B]/20 dark:bg-[#0B261F]/95 dark:text-[#C6A66B]">
                    <span>
                      {group.kelas} ({group.items.length} santri)
                    </span>
                    {kelasFilter && (
                      <button
                        type="button"
                        onClick={() => {
                          setKelasFilter('');
                          setSelectedSantriId(null);
                        }}
                        className="text-[11px] font-bold normal-case tracking-normal text-[#123D32] underline dark:text-[#FFFDF8]"
                      >
                        Ganti Kelas
                      </button>
                    )}
                  </div>
                  <div className="divide-y divide-[#E5DCCB]/70 dark:divide-[#C6A66B]/15">
                    {group.items.map((s) => {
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
                              ? 'border-l-2 border-l-[#C6A66B] bg-secondary'
                              : 'hover:bg-secondary/50'
                          }`}
                        >
                          <div className="min-w-0">
                            <p
                              className={`text-sm font-bold truncate ${
                                active
                                  ? 'text-[#123D32] dark:text-[#FFFDF8]'
                                  : 'text-[#252822] dark:text-[#FFFDF8]'
                              }`}
                            >
                              {s.nama_santri}
                            </p>
                            <p className="text-xs text-[#5A5C52] tabular-nums dark:text-[#C9C2B0]">
                              {s.nomor_induk} · {s.kelas}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-sm font-bold text-[#123D32] tabular-nums dark:text-[#C6A66B]">
                              {formatRupiah(Number(s.saldo_ledger))}
                            </p>
                            {s.terakhir_transaksi && (
                              <p className="text-[11px] text-[#5A5C52] tabular-nums dark:text-[#C9C2B0]">
                                {formatTanggalIndonesia(s.terakhir_transaksi)}
                              </p>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Panel Catat Transaksi & Riwayat */}
        <section className="xl:col-span-7 min-w-0 space-y-6">
          {!selectedRow ? (
            <div className="luxury-card rounded-2xl">
              <EmptyState
                icon={Wallet}
                title="Pilih Rekening Tabungan Santri"
                description="Pilih nama santri di panel sebelah kiri untuk mencatat setoran, penarikan, atau melihat mutasi tabungan."
              />
            </div>
          ) : (
            <>
              <div className="luxury-card min-w-0 overflow-hidden rounded-2xl p-5 sm:p-6">
                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-4 border-b border-[#E5DCCB] pb-4 dark:border-[#C6A66B]/20">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#C6A66B]">
                      Rekening Tabungan Terpilih
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold text-[#123D32] dark:text-[#FFFDF8]">
                        {selectedRow.nama_santri} ·{' '}
                        <span className="text-sm tabular-nums text-[#8C6D32] dark:text-[#C6A66B]">
                          {selectedRow.nomor_induk}
                        </span>
                      </h2>
                      <button
                        type="button"
                        onClick={() => openSantriDetail(selectedRow.id)}
                        className="luxury-btn-outline inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                      >
                        <Eye className="h-3 w-3 text-[#C6A66B]" />
                        <span>Profil</span>
                      </button>
                    </div>
                  </div>

                  <div className="w-full sm:w-auto rounded-xl border border-[#C6A66B]/55 bg-[#123D32] px-4 py-2.5 text-left sm:text-right text-[#FFFDF8]">
                    <p className="flex items-center justify-start sm:justify-end gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#C6A66B]">
                      <Wallet className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Saldo Ledger Saat Ini</span>
                    </p>
                    <p className="mt-0.5 text-xl font-bold text-[#FFFDF8] tabular-nums">
                      {formatRupiah(saldoSaatIni)}
                    </p>
                  </div>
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

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <span className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]">
                        Jenis Transaksi
                      </span>
                      <div className="grid grid-cols-2 gap-1 rounded-xl border border-[#E5DCCB] bg-[#F2ECE0] p-1 dark:border-[#C6A66B]/20 dark:bg-[#0B261F]">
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
                            className={`rounded-lg py-2 text-xs font-bold transition-colors ${
                              jenisTransaksi === jenis.id
                                ? 'bg-[#123D32] text-[#FFFDF8] shadow-xs dark:bg-[#194B3C] dark:text-[#C6A66B]'
                                : 'text-[#5A5C52] hover:text-[#123D32] dark:text-[#C9C2B0] dark:hover:text-[#FFFDF8]'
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
                        className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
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
                        className="luxury-input px-3.5 py-2 text-sm tabular-nums font-bold"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="tab-catatan"
                      className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
                    >
                      Keterangan Singkat (Opsional)
                    </label>
                    <input
                      id="tab-catatan"
                      type="text"
                      value={keterangan}
                      onChange={(e) => setKeterangan(e.target.value)}
                      placeholder="Contoh: Uang jajan istirahat pagi"
                      className="luxury-input px-3.5 py-2 text-sm"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="luxury-btn-emerald inline-flex items-center justify-center rounded-xl px-5 py-2.5 text-sm font-bold disabled:opacity-50"
                    >
                      {submitting
                        ? 'Menyimpan Transaksi...'
                        : 'Simpan Transaksi Tabungan'}
                    </button>
                  </div>
                </form>
              </div>

              <div className="luxury-card min-w-0 overflow-hidden rounded-2xl">
                <div className="flex flex-col gap-3 border-b border-[#E5DCCB] px-4 sm:px-6 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-[#C6A66B]/20">
                  <h3 className="text-base font-bold text-[#123D32] dark:text-[#FFFDF8]">
                    Riwayat Transaksi Tabungan
                  </h3>

                  <div className="flex flex-wrap sm:inline-flex items-center gap-1 rounded-xl border border-[#E5DCCB] bg-[#F2ECE0] p-1 w-full sm:w-auto dark:border-[#C6A66B]/20 dark:bg-[#0B261F]">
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
                        className={`flex-1 sm:flex-initial rounded-lg px-3 py-1.5 text-center text-xs font-bold transition-colors ${
                          jenisFilter === item.id
                            ? 'bg-[#123D32] text-[#FFFDF8] shadow-xs dark:bg-[#194B3C] dark:text-[#C6A66B]'
                            : 'text-[#5A5C52] hover:text-[#123D32] dark:text-[#C9C2B0] dark:hover:text-[#FFFDF8]'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Mobile Card View (< md) */}
                <div className="md:hidden divide-y divide-[#E5DCCB]/70 dark:divide-[#C6A66B]/15">
                  {loadingHistory ? (
                    <div className="p-4 space-y-3">
                      {[1, 2, 3].map((i) => (
                        <div key={i} className="luxury-skeleton h-20 rounded-xl" />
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
                              className={`inline-flex items-center gap-1 text-xs font-bold ${
                                tx.jenis_transaksi === 'setoran'
                                  ? 'text-[#123D32] dark:text-[#C6A66B]'
                                  : 'text-[#762F3B] dark:text-[#E89AA6]'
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
                            <p className="mt-0.5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                              {tx.keterangan || '-'}
                              {tx.nama_petugas ? ` · ${tx.nama_petugas}` : ''}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-sm font-bold tabular-nums text-[#252822] dark:text-[#FFFDF8]">
                              {tx.jenis_transaksi === 'setoran' ? '+' : '-'}
                              {formatRupiah(Number(tx.nominal))}
                            </p>
                            <p className="text-[11px] text-[#5A5C52] tabular-nums dark:text-[#C9C2B0]">
                              Saldo {formatRupiah(Number(tx.saldo_baru))}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                          <span className="tabular-nums">
                            {formatTanggalIndonesia(tx.tanggal_transaksi)}
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedTx(tx)}
                            className="luxury-btn-outline inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold"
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
                        <th className="px-5 py-3.5">Tanggal</th>
                        <th className="px-4 py-3.5">Jenis &amp; Keterangan</th>
                        <th className="px-4 py-3.5 text-right">Nominal</th>
                        <th className="px-4 py-3.5 text-right">Saldo Baru</th>
                        <th className="px-5 py-3.5 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5DCCB]/70 dark:divide-[#C6A66B]/15">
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
                            className="hover:bg-[#F2ECE0]/45 transition-colors dark:hover:bg-[#16473A]/35"
                          >
                            <td className="px-5 py-3.5 text-xs text-[#5A5C52] tabular-nums whitespace-nowrap dark:text-[#C9C2B0]">
                              {formatTanggalIndonesia(tx.tanggal_transaksi)}
                            </td>
                            <td className="px-4 py-3.5">
                              <span
                                className={`inline-flex items-center gap-1 text-xs font-bold ${
                                  tx.jenis_transaksi === 'setoran'
                                    ? 'text-[#123D32] dark:text-[#C6A66B]'
                                    : 'text-[#762F3B] dark:text-[#E89AA6]'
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
                              <p className="text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                                {tx.keterangan || '-'}
                                {tx.nama_petugas ? ` · ${tx.nama_petugas}` : ''}
                              </p>
                            </td>
                            <td className="px-4 py-3.5 text-right font-bold tabular-nums text-[#252822] dark:text-[#FFFDF8]">
                              {tx.jenis_transaksi === 'setoran' ? '+' : '-'}
                              {formatRupiah(Number(tx.nominal))}
                            </td>
                            <td className="px-4 py-3.5 text-right font-bold text-[#123D32] tabular-nums dark:text-[#C6A66B]">
                              {formatRupiah(Number(tx.saldo_baru))}
                            </td>
                            <td className="px-5 py-3.5 text-right">
                              <button
                                type="button"
                                onClick={() => setSelectedTx(tx)}
                                className="luxury-btn-outline inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap"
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
            <div className="rounded-xl border border-[#C6A66B]/55 bg-[#123D32] p-4 text-[#FFFDF8]">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#C6A66B]">
                  {selectedTx.jenis_transaksi === 'setoran' ? (
                    <ArrowDownLeft className="h-4 w-4" />
                  ) : (
                    <ArrowUpRight className="h-4 w-4" />
                  )}
                  {selectedTx.jenis_transaksi === 'setoran'
                    ? 'Setoran Tabungan'
                    : 'Penarikan Tabungan'}
                </span>
                <span className="text-xs text-[#E5DCCB] tabular-nums">
                  {formatTanggalIndonesia(selectedTx.tanggal_transaksi)}
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold text-[#FFFDF8] tabular-nums">
                {selectedTx.jenis_transaksi === 'setoran' ? '+' : '-'}
                {formatRupiah(Number(selectedTx.nominal))}
              </p>
            </div>

            <dl className="divide-y divide-[#E5DCCB]/70 text-xs dark:divide-[#C6A66B]/15">
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#5A5C52] dark:text-[#C9C2B0]">
                  Saldo Sebelumnya
                </dt>
                <dd className="font-semibold text-[#252822] tabular-nums dark:text-[#FFFDF8]">
                  {formatRupiah(Number(selectedTx.saldo_sebelumnya))}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#5A5C52] dark:text-[#C9C2B0]">
                  Saldo Setelah Mutasi
                </dt>
                <dd className="font-bold text-[#123D32] tabular-nums dark:text-[#C6A66B]">
                  {formatRupiah(Number(selectedTx.saldo_baru))}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#5A5C52] dark:text-[#C9C2B0]">
                  Keterangan
                </dt>
                <dd className="text-right font-semibold text-[#252822] dark:text-[#FFFDF8]">
                  {selectedTx.keterangan || '-'}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#5A5C52] dark:text-[#C9C2B0]">
                  Petugas Pencatat
                </dt>
                <dd className="font-semibold text-[#252822] dark:text-[#FFFDF8]">
                  {selectedTx.nama_petugas || 'Staf Administrasi'}
                </dd>
              </div>
            </dl>

            <div className="flex justify-end border-t border-[#E5DCCB] pt-4 dark:border-[#C6A66B]/20">
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                className="luxury-btn-emerald rounded-xl px-4 py-2 text-xs font-bold"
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
