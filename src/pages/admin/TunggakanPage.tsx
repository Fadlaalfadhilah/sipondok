import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  Plus,
  Search,
  Send,
  User,
  XCircle,
} from 'lucide-react';
import { DataPagination } from '../../components/ui/DataPagination';
import { EmptyState } from '../../components/ui/EmptyState';
import { TableRowsSkeleton } from '../../components/ui/LoadingSkeleton';
import { ModalDrawer } from '../../components/ui/ModalDrawer';
import { useToast } from '../../components/ui/ToastProvider';
import { useSipondokData } from '../../context/SipondokDataContext';
import type {
  JenisTagihan,
  LogPengirimanRow,
  SantriRow,
  TunggakanRow,
} from '../../types/sipondok';
import {
  formatRupiah,
  formatTanggalIndonesia,
  isPastDueDate,
} from '../../utils/sipondokLogic';

type FilterStatus = 'semua' | 'belum-lunas' | 'lewat-batas' | 'lunas';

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
    kirimTunggakan,
    createTunggakan,
    openSantriDetail,
    navigateWithIntent,
  } = useSipondokData();
  const { showToast } = useToast();

  const [daftarTunggakan, setDaftarTunggakan] = useState<TunggakanRow[]>([]);
  const [daftarSantri, setDaftarSantri] = useState<SantriRow[]>([]);
  const [daftarLogs, setDaftarLogs] = useState<LogPengirimanRow[]>([]);
  const [selectedTunggakan, setSelectedTunggakan] =
    useState<TunggakanRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterStatus>('semua');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [sending, setSending] = useState(false);
  const [actionError, setActionError] = useState('');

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

  async function loadAll() {
    setLoading(true);
    setLoadError('');
    try {
      const [tRows, sRows, lRows] = await Promise.all([
        listTunggakan(),
        listSantri('', ''),
        listTunggakanLogs(),
      ]);
      setDaftarTunggakan(tRows);
      setDaftarSantri(sRows);
      setDaftarLogs(lRows);
      if (!santriId && sRows.length > 0) {
        setSantriId(String(sRows[0].id));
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
  }

  useEffect(() => {
    void loadAll();
  }, []);

  const term = query.trim().toLowerCase();
  const filtered = daftarTunggakan.filter((t) => {
    const matchQuery =
      !term ||
      t.nama_santri.toLowerCase().includes(term) ||
      t.nomor_induk.toLowerCase().includes(term) ||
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

    return matchQuery && matchFilter;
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

  async function handleSendSelected() {
    setActionError('');
    if (selectedIds.length === 0) {
      setActionError(
        'Pilih minimal satu santri bertunggakan untuk dikirim informasinya.'
      );
      return;
    }

    setSending(true);
    try {
      const res = await kirimTunggakan({
        tunggakan_ids: selectedIds,
        tipe_pesan: 'informasi_bulanan',
      });
      setSelectedIds([]);
      showToast({
        variant: res.gagal > 0 ? 'info' : 'success',
        title: `Pengiriman Info Diproses (${res.totalDiproses})`,
        message: `${res.terkirim} terkirim ke WA valid, ${res.gagal} gagal kontak untuk perbaikan nomor.`,
      });
      await loadAll();
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Gagal mencatat pengiriman informasi tunggakan.'
      );
    } finally {
      setSending(false);
    }
  }

  async function handleAutoReminder() {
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

    setSending(true);
    try {
      const res = await kirimTunggakan({
        tunggakan_ids: overdueIds,
        tipe_pesan: 'pengingat_otomatis',
      });
      showToast({
        variant: 'success',
        title: `Pengingat Jatuh Tempo (${res.totalDiproses})`,
        message: `${res.terkirim} terkirim, ${res.gagal} gagal kontak.`,
      });
      await loadAll();
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Gagal menjalankan pengingat jatuh tempo.'
      );
    } finally {
      setSending(false);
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

      {/* Daftar Tunggakan & Aksi Pengiriman */}
      <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 p-4 sm:p-5 space-y-4 dark:border-slate-800">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Daftar Tunggakan &amp; Penyampaian Informasi
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Kelola tagihan santri, kirim informasi massal ke wali santri, dan pantau status kontak WhatsApp.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCreateForm((v) => !v)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Plus className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {showCreateForm ? 'Tutup Form Tagihan' : 'Tambah Tagihan'}
                </span>
              </button>

              <button
                type="button"
                disabled={sending}
                onClick={() => void handleAutoReminder()}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-50 transition-colors dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-300"
              >
                <BellRing className="h-3.5 w-3.5 shrink-0" />
                <span>Pengingat Jatuh Tempo</span>
              </button>

              <button
                type="button"
                disabled={sending}
                onClick={() => void handleSendSelected()}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-50 transition-colors"
              >
                <Send className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {sending
                    ? 'Memproses...'
                    : `Kirim Info Terpilih (${selectedIds.length})`}
                </span>
              </button>
            </div>
          </div>

          {showCreateForm && (
            <form
              onSubmit={handleCreateTunggakan}
              className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3 dark:border-slate-700 dark:bg-slate-800/60"
            >
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Tambah Tagihan Tunggakan Baru
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div className="lg:col-span-2">
                  <label
                    htmlFor="tg-santri"
                    className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                  >
                    Santri
                  </label>
                  <select
                    id="tg-santri"
                    value={santriId}
                    onChange={(e) => setSantriId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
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

                <div>
                  <label
                    htmlFor="tg-jenis"
                    className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                  >
                    Jenis Tagihan
                  </label>
                  <select
                    id="tg-jenis"
                    value={jenisTagihan}
                    onChange={(e) =>
                      setJenisTagihan(e.target.value as JenisTagihan)
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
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
                    className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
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
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono tabular-nums text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="tg-batas"
                    className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                  >
                    Batas Pembayaran
                  </label>
                  <input
                    id="tg-batas"
                    type="date"
                    value={batasPembayaran}
                    onChange={(e) => setBatasPembayaran(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label
                    htmlFor="tg-ket"
                    className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                  >
                    Keterangan Tagihan
                  </label>
                  <input
                    id="tg-ket"
                    type="text"
                    value={keterangan}
                    onChange={(e) => setKeterangan(e.target.value)}
                    placeholder="Contoh: Syahriah 4 Bulanan Periode Genap 2026"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
                <button
                  type="submit"
                  disabled={creating || !santriId}
                  className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap"
                >
                  {creating ? 'Menyimpan...' : 'Simpan Tagihan'}
                </button>
              </div>
            </form>
          )}

          {/* Pencarian & Segmented Filter */}
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="relative flex-1 min-w-0 md:max-w-md">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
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
                placeholder="Cari NIS, nama santri, wali, atau jenis tagihan..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5">
              <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 w-full sm:w-auto dark:bg-slate-800">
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
                    className={`rounded-md px-2.5 sm:px-3 py-1.5 text-center text-xs font-medium transition-colors ${
                      filter === tab.id
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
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
                  className="self-start sm:self-center text-xs font-medium text-emerald-700 hover:text-emerald-800 dark:text-emerald-400 whitespace-nowrap"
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
              className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{actionError}</span>
            </div>
          )}
        </div>

        {/* Mobile Card View (< md) */}
        <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
          {loading ? (
            <div className="p-4 space-y-3 animate-pulse">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-28 rounded-lg bg-slate-100 dark:bg-slate-800"
                />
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
                        className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => openSantriDetail(t.santri_id)}
                            className="text-left text-sm font-semibold text-slate-900 hover:text-emerald-700 dark:text-slate-100 dark:hover:text-emerald-400"
                          >
                            {t.nama_santri}
                          </button>
                          <p className="text-xs text-slate-500 dark:text-slate-400 break-words">
                            <span className="font-mono tabular-nums">
                              {t.nomor_induk}
                            </span>
                            {' · '}
                            <span>{t.nama_wali ?? '-'}</span>
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p
                            className={`font-mono text-sm font-bold tabular-nums ${
                              t.status_lunas === 'lunas' || sisa === 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {t.status_lunas === 'lunas' || sisa === 0
                              ? 'Lunas'
                              : formatRupiah(sisa)}
                          </p>
                          <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                            dari {formatRupiah(Number(t.nominal_tagihan))}
                          </p>
                        </div>
                      </div>

                      <div className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800/50">
                        <p className="font-medium text-slate-800 dark:text-slate-200">
                          {t.jenis_tagihan}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400">
                          {t.keterangan}
                        </p>
                        <p
                          className={`mt-1 tabular-nums ${
                            overdue
                              ? 'text-rose-700 font-medium dark:text-rose-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          Batas: {formatTanggalIndonesia(t.batas_pembayaran)}
                          {overdue && ' (Terlewat)'}
                        </p>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          {t.status_pengiriman === 'terkirim' && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">Terkirim</span>
                            </span>
                          )}
                          {t.status_pengiriman === 'belum_dikirim' && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-400">
                              <Clock className="h-3.5 w-3.5 shrink-0" />
                              <span>Belum Dikirim</span>
                            </span>
                          )}
                          {t.status_pengiriman === 'gagal_kontak' && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 dark:text-rose-400">
                              <XCircle className="h-3.5 w-3.5 shrink-0" />
                              <span>Gagal Kontak</span>
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedTunggakan(t)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Detail</span>
                        </button>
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
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                <th className="w-10 px-5 py-3">
                  <span className="sr-only">Pilih</span>
                </th>
                <th className="px-4 py-3">Santri &amp; Wali</th>
                <th className="px-4 py-3">Tagihan &amp; Batas Bayar</th>
                <th className="px-4 py-3 text-right">Sisa Tunggakan</th>
                <th className="px-4 py-3">Status Pengiriman</th>
                <th className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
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
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-5 py-3">
                        {t.status_lunas !== 'lunas' && sisa > 0 && (
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSelect(t.id)}
                            aria-label={`Pilih tunggakan ${t.nama_santri}`}
                            className="h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                          />
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => openSantriDetail(t.santri_id)}
                          className="text-left font-medium text-slate-900 hover:text-emerald-700 hover:underline dark:text-slate-100 dark:hover:text-emerald-400"
                        >
                          {t.nama_santri}
                        </button>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono tabular-nums">
                            {t.nomor_induk}
                          </span>
                          {' · '}
                          <span>{t.nama_wali ?? '-'}</span>
                          {' · '}
                          <span className="font-mono tabular-nums">
                            {t.no_wa_wali ?? '-'}
                          </span>
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-slate-800 dark:text-slate-200">
                          {t.jenis_tagihan}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {t.keterangan}
                        </p>
                        <p
                          className={`text-xs tabular-nums ${
                            overdue
                              ? 'text-rose-700 font-medium dark:text-rose-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          Batas: {formatTanggalIndonesia(t.batas_pembayaran)}
                          {overdue && ' (Terlewat)'}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <p
                          className={`font-mono font-semibold tabular-nums ${
                            t.status_lunas === 'lunas' || sisa === 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {t.status_lunas === 'lunas' || sisa === 0
                            ? 'Lunas'
                            : formatRupiah(sisa)}
                        </p>
                        <p className="font-mono text-xs text-slate-400 tabular-nums">
                          dari {formatRupiah(Number(t.nominal_tagihan))}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        {t.status_pengiriman === 'terkirim' && (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              Terkirim
                              {t.terakhir_dikirim
                                ? ` (${formatTanggalIndonesia(t.terakhir_dikirim)})`
                                : ''}
                            </span>
                          </span>
                        )}
                        {t.status_pengiriman === 'belum_dikirim' && (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">
                            <Clock className="h-3.5 w-3.5 shrink-0" />
                            <span>Belum Dikirim</span>
                          </span>
                        )}
                        {t.status_pengiriman === 'gagal_kontak' && (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700 dark:text-rose-400">
                            <XCircle className="h-3.5 w-3.5 shrink-0" />
                            <span>Gagal Kontak (Perbaiki WA)</span>
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedTunggakan(t)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Detail</span>
                        </button>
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

        <div className="border-t border-slate-200 bg-slate-50/70 px-4 sm:px-5 py-3 rounded-b-xl flex items-start sm:items-center gap-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
          <AlertTriangle className="mt-0.5 sm:mt-0 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
          <span>
            Kontak wali yang tidak valid ditandai{' '}
            <strong className="font-medium text-slate-800 dark:text-slate-200">
              Gagal Kontak
            </strong>{' '}
            agar staf dapat memperbaikinya di menu Data Santri.
          </span>
        </div>
      </section>

      {/* Ringkasan Log Pengiriman Terakhir */}
      <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-4 sm:px-5 py-4 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Log Pengiriman Informasi Terbaru
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Menampilkan catatan pengiriman informasi tunggakan dan pengingat jatuh tempo terakhir.
          </p>
        </div>

        {/* Mobile Log Cards (< md) */}
        <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
          {daftarLogs.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Belum ada riwayat pengiriman informasi tunggakan.
            </p>
          ) : (
            daftarLogs.slice(0, 6).map((log) => (
              <div key={log.id} className="p-4 space-y-1.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 dark:text-slate-100">
                      {log.nama_santri}{' '}
                      <span className="font-mono text-slate-500 dark:text-slate-400">
                        ({log.nomor_induk})
                      </span>
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">
                      {log.jenis_tagihan} ·{' '}
                      {log.tipe_pesan === 'pengingat_otomatis'
                        ? 'Pengingat Jatuh Tempo'
                        : 'Informasi Bulanan'}
                    </p>
                  </div>
                  {log.status_kirim === 'terkirim' ? (
                    <span className="shrink-0 font-medium text-emerald-700 dark:text-emerald-400">
                      Terkirim
                    </span>
                  ) : (
                    <span className="shrink-0 font-medium text-rose-700 dark:text-rose-400">
                      Gagal
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-slate-500 dark:text-slate-400">
                  <span className="font-mono tabular-nums">{log.no_wa_tujuan}</span>
                  <span className="tabular-nums">
                    {formatTanggalIndonesia(log.dikirim_pada)}
                  </span>
                </div>
                {log.catatan_error && (
                  <p className="text-rose-600 dark:text-rose-400">
                    {log.catatan_error}
                  </p>
                )}
              </div>
            ))
          )}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                <th className="px-5 py-3">Waktu Kirim</th>
                <th className="px-4 py-3">Santri &amp; Tagihan</th>
                <th className="px-4 py-3">Tujuan WA &amp; Tipe</th>
                <th className="px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {daftarLogs.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-5 py-6 text-center text-slate-500 dark:text-slate-400"
                  >
                    Belum ada riwayat pengiriman informasi tunggakan.
                  </td>
                </tr>
              ) : (
                daftarLogs.slice(0, 6).map((log) => (
                  <tr
                    key={log.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-5 py-3 text-slate-600 tabular-nums whitespace-nowrap dark:text-slate-400">
                      {formatTanggalIndonesia(log.dikirim_pada)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900 dark:text-slate-100">
                        {log.nama_santri}{' '}
                        <span className="font-mono text-slate-500 dark:text-slate-400">
                          ({log.nomor_induk})
                        </span>
                      </p>
                      <p className="text-slate-500 dark:text-slate-400">
                        {log.jenis_tagihan}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-mono text-slate-800 dark:text-slate-200">
                        {log.no_wa_tujuan}
                      </p>
                      <p className="text-slate-500 dark:text-slate-400">
                        {log.tipe_pesan === 'pengingat_otomatis'
                          ? 'Pengingat Jatuh Tempo'
                          : 'Informasi Bulanan'}
                      </p>
                    </td>
                    <td className="px-5 py-3">
                      {log.status_kirim === 'terkirim' ? (
                        <span className="font-medium text-emerald-700 dark:text-emerald-400">
                          Terkirim
                        </span>
                      ) : (
                        <div>
                          <span className="font-medium text-rose-700 dark:text-rose-400">
                            Gagal
                          </span>
                          {log.catatan_error && (
                            <p className="text-slate-500 dark:text-slate-400">
                              {log.catatan_error}
                            </p>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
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
        {selectedTunggakan && (() => {
          const total = Number(selectedTunggakan.nominal_tagihan);
          const sisa = Number(selectedTunggakan.sisa_nominal);
          const terbayar = Math.max(0, total - sisa);
          const pct = total > 0 ? Math.min(100, Math.round((terbayar / total) * 100)) : 0;
          const relatedLog = daftarLogs.find(
            (l) => l.tunggakan_id === selectedTunggakan.id
          );

          return (
            <div className="space-y-4 text-xs">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2 dark:border-slate-800 dark:bg-slate-800/50">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {selectedTunggakan.jenis_tagihan}
                    </p>
                    <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                      {selectedTunggakan.keterangan}
                    </p>
                  </div>
                  <span
                    className={`rounded-md px-2 py-1 font-medium whitespace-nowrap ${
                      sisa <= 0
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : isPastDueDate(selectedTunggakan)
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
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

                <div className="pt-2">
                  <div className="flex justify-between text-[11px] text-slate-500 mb-1 dark:text-slate-400">
                    <span>Progres Pembayaran</span>
                    <span className="font-mono tabular-nums">{pct}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                    <div
                      style={{ width: `${pct}%` }}
                      className="h-full rounded-full bg-emerald-600 transition-all"
                    />
                  </div>
                </div>
              </div>

              <dl className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 p-4 sm:grid-cols-2 dark:border-slate-800">
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">
                    Total Tagihan
                  </dt>
                  <dd className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                    {formatRupiah(total)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">
                    Sisa Belum Lunas
                  </dt>
                  <dd className="mt-0.5 font-mono text-sm font-semibold text-amber-700 tabular-nums dark:text-amber-400">
                    {formatRupiah(sisa)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">
                    Batas Pembayaran
                  </dt>
                  <dd className="mt-0.5 font-medium text-slate-900 tabular-nums dark:text-slate-100">
                    {formatTanggalIndonesia(selectedTunggakan.batas_pembayaran)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">
                    Wali &amp; Nomor WA
                  </dt>
                  <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                    {selectedTunggakan.nama_wali ?? '-'} (
                    <span className="font-mono">
                      {selectedTunggakan.no_wa_wali ?? '-'}
                    </span>
                    )
                  </dd>
                </div>
              </dl>

              {relatedLog && (
                <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    Catatan Pengiriman WA Terakhir (
                    {formatTanggalIndonesia(relatedLog.dikirim_pada)})
                  </p>
                  <p className="mt-1 text-slate-600 leading-relaxed dark:text-slate-300">
                    {relatedLog.isi_pesan}
                  </p>
                  {relatedLog.catatan_error && (
                    <p className="mt-1 text-rose-600 font-medium dark:text-rose-400">
                      Catatan: {relatedLog.catatan_error}
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedTunggakan(null)}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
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
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <User className="h-3.5 w-3.5" />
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
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 font-medium text-white hover:bg-emerald-800"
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
    </div>
  );
}
