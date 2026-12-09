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
import { motion, useReducedMotion } from 'motion/react';
import { DataPagination } from '../../components/ui/DataPagination';
import { EmptyState } from '../../components/ui/EmptyState';
import { TableRowsSkeleton } from '../../components/ui/LoadingSkeleton';
import { ModalDrawer } from '../../components/ui/ModalDrawer';
import { SantriClassSelector } from '../../components/ui/SantriClassSelector';
import { useToast } from '../../components/ui/ToastProvider';
import { useSipondokData } from '../../context/SipondokDataContext';
import type {
  JenisTagihan,
  LogPengirimanRow,
  SantriRow,
  TunggakanRow,
} from '../../types/sipondok';
import {
  extractSortedKelasOptions,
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
                onClick={() => void handleAutoReminder()}
                className="luxury-btn-burgundy inline-flex items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold disabled:opacity-50"
              >
                <BellRing className="h-3.5 w-3.5 shrink-0" />
                <span>Pengingat Jatuh Tempo</span>
              </button>

              <button
                type="button"
                disabled={sending}
                onClick={() => void handleSendSelected()}
                className="luxury-btn-emerald inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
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
                        <button
                          type="button"
                          onClick={() => setSelectedTunggakan(t)}
                          className="luxury-btn-outline inline-flex shrink-0 items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold"
                        >
                          <Eye className="h-3.5 w-3.5 text-[#C6A66B]" />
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
                        {t.status_pengiriman === 'belum_dikirim' && (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5A5C52] dark:text-[#C9C2B0]">
                            <Clock className="h-3.5 w-3.5 shrink-0" />
                            <span>Belum Dikirim</span>
                          </span>
                        )}
                        {t.status_pengiriman === 'gagal_kontak' && (
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#762F3B] dark:text-[#E89AA6]">
                            <XCircle className="h-3.5 w-3.5 shrink-0" />
                            <span>Gagal Kontak (Perbaiki WA)</span>
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedTunggakan(t)}
                          className="luxury-btn-outline inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                        >
                          <Eye className="h-3.5 w-3.5 text-[#C6A66B]" />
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
        <div className="border-b border-[#E5DCCB] px-4 sm:px-6 py-4 dark:border-[#C6A66B]/20">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#C6A66B]">
            Catatan Notifikasi
          </p>
          <h3 className="mt-0.5 text-base font-bold text-[#123D32] dark:text-[#FFFDF8]">
            Log Pengiriman Informasi Terbaru
          </h3>
          <p className="mt-0.5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
            Menampilkan catatan pengiriman informasi tunggakan dan pengingat jatuh tempo terakhir.
          </p>
        </div>

        {/* Mobile Log Cards (< md) */}
        <div className="md:hidden divide-y divide-[#E5DCCB]/70 dark:divide-[#C6A66B]/15">
          {daftarLogs.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
              Belum ada riwayat pengiriman informasi tunggakan.
            </p>
          ) : (
            daftarLogs.slice(0, 6).map((log) => (
              <div key={log.id} className="p-4 space-y-1.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-[#252822] dark:text-[#FFFDF8]">
                      {log.nama_santri}{' '}
                      <span className="tabular-nums font-normal text-[#5A5C52] dark:text-[#C9C2B0]">
                        ({log.nomor_induk})
                      </span>
                    </p>
                    <p className="text-[#5A5C52] dark:text-[#C9C2B0]">
                      {log.jenis_tagihan} ·{' '}
                      {log.tipe_pesan === 'pengingat_otomatis'
                        ? 'Pengingat Jatuh Tempo'
                        : 'Informasi Bulanan'}
                    </p>
                  </div>
                  {log.status_kirim === 'terkirim' ? (
                    <span className="shrink-0 font-bold text-[#123D32] dark:text-[#C6A66B]">
                      Terkirim
                    </span>
                  ) : (
                    <span className="shrink-0 font-bold text-[#762F3B] dark:text-[#E89AA6]">
                      Gagal
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[#5A5C52] dark:text-[#C9C2B0]">
                  <span className="tabular-nums">{log.no_wa_tujuan}</span>
                  <span className="tabular-nums">
                    {formatTanggalIndonesia(log.dikirim_pada)}
                  </span>
                </div>
                {log.catatan_error && (
                  <p className="text-[#762F3B] dark:text-[#E89AA6]">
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
              <tr className="border-b border-[#E5DCCB] bg-[#F2ECE0]/80 text-[11px] font-bold uppercase tracking-wider text-[#123D32] dark:border-[#C6A66B]/20 dark:bg-[#0B261F] dark:text-[#C6A66B]">
                <th className="px-5 py-3.5">Waktu Kirim</th>
                <th className="px-4 py-3.5">Santri &amp; Tagihan</th>
                <th className="px-4 py-3.5">Tujuan WA &amp; Tipe</th>
                <th className="px-5 py-3.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5DCCB]/70 dark:divide-[#C6A66B]/15">
              {daftarLogs.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-5 py-6 text-center text-[#5A5C52] dark:text-[#C9C2B0]"
                  >
                    Belum ada riwayat pengiriman informasi tunggakan.
                  </td>
                </tr>
              ) : (
                daftarLogs.slice(0, 6).map((log) => (
                  <tr
                    key={log.id}
                    className="hover:bg-[#F2ECE0]/45 transition-colors dark:hover:bg-[#16473A]/35"
                  >
                    <td className="px-5 py-3.5 text-[#5A5C52] tabular-nums whitespace-nowrap dark:text-[#C9C2B0]">
                      {formatTanggalIndonesia(log.dikirim_pada)}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-bold text-[#252822] dark:text-[#FFFDF8]">
                        {log.nama_santri}{' '}
                        <span className="tabular-nums font-normal text-[#5A5C52] dark:text-[#C9C2B0]">
                          ({log.nomor_induk})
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
                        {log.tipe_pesan === 'pengingat_otomatis'
                          ? 'Pengingat Jatuh Tempo'
                          : 'Informasi Bulanan'}
                      </p>
                    </td>
                    <td className="px-5 py-3.5">
                      {log.status_kirim === 'terkirim' ? (
                        <span className="font-bold text-[#123D32] dark:text-[#C6A66B]">
                          Terkirim
                        </span>
                      ) : (
                        <div>
                          <span className="font-bold text-[#762F3B] dark:text-[#E89AA6]">
                            Gagal
                          </span>
                          {log.catatan_error && (
                            <p className="text-[#5A5C52] dark:text-[#C9C2B0]">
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
    </div>
  );
}
