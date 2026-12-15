import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Eye,
  History,
  Printer,
  ReceiptText,
  Search,
  Send,
  User,
  Wallet,
} from 'lucide-react';
import { DataPagination } from '../../components/ui/DataPagination';
import { EmptyState } from '../../components/ui/EmptyState';
import { TableRowsSkeleton } from '../../components/ui/LoadingSkeleton';
import { ModalDrawer } from '../../components/ui/ModalDrawer';
import { useSipondokData } from '../../context/SipondokDataContext';
import type {
  LogPengirimanRow,
  PembayaranRow,
  TabunganTxRow,
} from '../../types/sipondok';
import {
  extractSortedKelasOptions,
  formatRupiah,
  formatTanggalIndonesia,
  getStatusVerifikasiLabel,
} from '../../utils/sipondokLogic';

type RiwayatTab = 'pembayaran' | 'tabungan' | 'pengiriman';
const PAGE_SIZE = 7;

export function RiwayatPage() {
  const {
    listPembayaran,
    listTunggakanLogs,
    listSantri,
    getTabunganRiwayat,
    getPembayaranProofUrl,
    openSantriDetail,
  } = useSipondokData();

  const [tab, setTab] = useState<RiwayatTab>('pembayaran');
  const [pembayaran, setPembayaran] = useState<PembayaranRow[]>([]);
  const [tabunganTx, setTabunganTx] = useState<TabunganTxRow[]>([]);
  const [logs, setLogs] = useState<LogPengirimanRow[]>([]);
  const [kelasOptions, setKelasOptions] = useState<string[]>([]);
  const [santriKelasMap, setSantriKelasMap] = useState<Record<number, string>>(
    {}
  );
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [query, setQuery] = useState('');
  const [kelasFilter, setKelasFilter] = useState('');
  const [subFilter, setSubFilter] = useState('semua');
  const [page, setPage] = useState(1);

  const [selectedPembayaran, setSelectedPembayaran] =
    useState<PembayaranRow | null>(null);
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);
  const [proofLoading, setProofLoading] = useState(false);
  const [proofError, setProofError] = useState('');
  const [selectedTabungan, setSelectedTabungan] =
    useState<TabunganTxRow | null>(null);
  const [selectedLog, setSelectedLog] = useState<LogPengirimanRow | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setErrorMsg('');
      try {
        const [pRows, lRows, sRows] = await Promise.all([
          listPembayaran(''),
          listTunggakanLogs(),
          listSantri('', ''),
        ]);

        const txBatches = await Promise.all(
          sRows.slice(0, 30).map((s) => getTabunganRiwayat(s.id))
        );
        const flatTx = txBatches.flat().sort((a, b) => b.id - a.id);

        if (!active) return;
        const kMap: Record<number, string> = {};
        for (const s of sRows) {
          kMap[s.id] = s.kelas;
        }
        setKelasOptions(extractSortedKelasOptions(sRows));
        setSantriKelasMap(kMap);
        setPembayaran(pRows);
        setLogs(lRows);
        setTabunganTx(flatTx);
      } catch (err) {
        if (active) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Gagal memuat riwayat aktivitas.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [listPembayaran, listTunggakanLogs, listSantri, getTabunganRiwayat]);

  const term = query.trim().toLowerCase();
  const normalizedKelasFilter = kelasFilter.trim().toLowerCase();

  const filteredPembayaran = pembayaran.filter((p) => {
    const rowKelas = String(p.kelas ?? santriKelasMap[p.santri_id] ?? '')
      .trim()
      .toLowerCase();
    const matchKelas =
      !normalizedKelasFilter || rowKelas === normalizedKelasFilter;
    const matchQ =
      !term ||
      p.nama_santri.toLowerCase().includes(term) ||
      p.nomor_induk.toLowerCase().includes(term) ||
      p.nomor_kuitansi.toLowerCase().includes(term) ||
      p.jenis_pembayaran.toLowerCase().includes(term);
    const matchF =
      subFilter === 'semua'
        ? true
        : subFilter.startsWith('status:')
          ? p.status_verifikasi === subFilter.slice(7)
          : p.metode_pembayaran === subFilter;
    return matchKelas && matchQ && matchF;
  });

  const filteredTabungan = tabunganTx.filter((tx) => {
    const rowKelas = String(tx.kelas ?? santriKelasMap[tx.santri_id] ?? '')
      .trim()
      .toLowerCase();
    const matchKelas =
      !normalizedKelasFilter || rowKelas === normalizedKelasFilter;
    const matchQ =
      !term ||
      (tx.nama_santri ?? '').toLowerCase().includes(term) ||
      (tx.nomor_induk ?? '').toLowerCase().includes(term) ||
      (tx.keterangan ?? '').toLowerCase().includes(term);
    const matchF =
      subFilter === 'semua' || tx.jenis_transaksi === subFilter;
    return matchKelas && matchQ && matchF;
  });

  const filteredLogs = logs.filter((l) => {
    const rowKelas = String(santriKelasMap[l.santri_id] ?? '')
      .trim()
      .toLowerCase();
    const matchKelas =
      !normalizedKelasFilter || rowKelas === normalizedKelasFilter;
    const matchQ =
      !term ||
      l.nama_santri.toLowerCase().includes(term) ||
      l.nomor_induk.toLowerCase().includes(term) ||
      l.no_wa_tujuan.toLowerCase().includes(term);
    const matchF = subFilter === 'semua' || l.status_kirim === subFilter;
    return matchKelas && matchQ && matchF;
  });

  const totalCount =
    tab === 'pembayaran'
      ? filteredPembayaran.length
      : tab === 'tabungan'
        ? filteredTabungan.length
        : filteredLogs.length;

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const start = (currentPage - 1) * PAGE_SIZE;

  const pagePembayaran = filteredPembayaran.slice(start, start + PAGE_SIZE);
  const pageTabungan = filteredTabungan.slice(start, start + PAGE_SIZE);
  const pageLogs = filteredLogs.slice(start, start + PAGE_SIZE);

  function switchTab(next: RiwayatTab) {
    setTab(next);
    setSubFilter('semua');
    setPage(1);
  }

  return (
    <div className="mx-auto max-w-7xl min-w-0 space-y-6">
      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-[#762F3B]/45 bg-[#FFFDF8] px-4 py-3 text-xs text-[#762F3B] dark:bg-[#2A1418] dark:text-[#E89AA6]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <section className="luxury-card min-w-0 overflow-hidden rounded-2xl">
        <div className="border-b border-[#E5DCCB] p-4 sm:p-6 space-y-4 dark:border-[#C6A66B]/20">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#C6A66B]">
                Jejak Audit Pondok
              </p>
              <h2 className="mt-0.5 text-base font-bold text-[#123D32] dark:text-[#FFFDF8]">
                Riwayat Terpadu Administrasi Pondok
              </h2>
              <p className="mt-0.5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                Telusuri seluruh catatan pembayaran, mutasi tabungan santri, dan log pengiriman info tunggakan.
              </p>
            </div>

            <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 rounded-xl border border-[#E5DCCB] bg-[#F2ECE0] p-1 w-full sm:w-auto dark:border-[#C6A66B]/20 dark:bg-[#0B261F]">
              {(
                [
                  { id: 'pembayaran', label: 'Pembayaran', icon: ReceiptText },
                  { id: 'tabungan', label: 'Tabungan', icon: Wallet },
                  { id: 'pengiriman', label: 'Log WA', icon: Send },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => switchTab(item.id)}
                    className={`inline-flex items-center justify-center gap-1 sm:gap-1.5 rounded-lg px-1.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-bold transition-colors ${
                      tab === item.id
                        ? 'bg-[#123D32] text-[#FFFDF8] shadow-xs dark:bg-[#194B3C] dark:text-[#C6A66B]'
                        : 'text-[#5A5C52] hover:text-[#123D32] dark:text-[#C9C2B0] dark:hover:text-[#FFFDF8]'
                    }`}
                  >
                    <Icon className="hidden min-[420px]:inline-block h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
            <select
              aria-label="Filter kelas riwayat"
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
              <label htmlFor="cari-riwayat-all" className="sr-only">
                Cari di riwayat
              </label>
              <input
                id="cari-riwayat-all"
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder={
                  kelasFilter
                    ? `Cari santri / kuitansi di ${kelasFilter}...`
                    : 'Pilih kelas dahulu atau cari NIS, nama santri, kuitansi...'
                }
                className="luxury-input py-2.5 pl-9 pr-4 text-sm"
              />
            </div>

            <select
              aria-label="Filter riwayat"
              value={subFilter}
              onChange={(e) => {
                setSubFilter(e.target.value);
                setPage(1);
              }}
              className="luxury-input w-full sm:w-52 px-3.5 py-2.5 text-xs font-semibold"
            >
              <option value="semua">Semua Kategori</option>
              {tab === 'pembayaran' && (
                <>
                  <option value="Tunai">Metode: Tunai</option>
                  <option value="Transfer BSI">Metode: Transfer BSI</option>
                  <option value="Virtual Account BSI">
                    Metode: Virtual Account BSI
                  </option>
                  <option value="status:menunggu_verifikasi">
                    Status: Menunggu Verifikasi
                  </option>
                  <option value="status:sah">Status: Sah</option>
                  <option value="status:ditolak">Status: Ditolak</option>
                </>
              )}
              {tab === 'tabungan' && (
                <>
                  <option value="setoran">Jenis: Setoran</option>
                  <option value="penarikan">Jenis: Penarikan</option>
                </>
              )}
              {tab === 'pengiriman' && (
                <>
                  <option value="terkirim">Status: Terkirim</option>
                  <option value="gagal">Status: Gagal</option>
                </>
              )}
            </select>
          </div>
        </div>

        {/* Mobile Card View (< md) */}
        <div className="md:hidden divide-y divide-[#E5DCCB]/70 dark:divide-[#C6A66B]/15">
          {tab === 'pembayaran' &&
            (loading ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="luxury-skeleton h-24 rounded-xl" />
                ))}
              </div>
            ) : pagePembayaran.length === 0 ? (
              <EmptyState
                icon={History}
                title="Tidak ada riwayat pembayaran"
                description="Belum ada transaksi pembayaran yang sesuai dengan filter atau pencarian Anda."
              />
            ) : (
              pagePembayaran.map((p) => (
                <div key={p.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#252822] dark:text-[#FFFDF8]">
                        {p.nama_santri}
                      </p>
                      <p className="text-xs text-[#5A5C52] tabular-nums dark:text-[#C9C2B0]">
                        {p.nomor_induk} · {p.nomor_kuitansi}
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-bold text-[#123D32] tabular-nums dark:text-[#C6A66B]">
                      {formatRupiah(Number(p.nominal))}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#252822] dark:text-[#FFFDF8]">
                        {p.jenis_pembayaran}{' '}
                        <span
                          className={`ml-1 inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            p.status_verifikasi === 'sah'
                              ? 'bg-[#194B3C]/12 text-[#123D32] dark:bg-[#194B3C]/40 dark:text-[#D5EFE4]'
                              : p.status_verifikasi === 'menunggu_verifikasi'
                                ? 'bg-[#C6A66B]/20 text-[#8B6A2E] dark:text-[#E2C893]'
                                : 'bg-[#762F3B]/15 text-[#762F3B] dark:text-[#E89AA6]'
                          }`}
                        >
                          {getStatusVerifikasiLabel(p.status_verifikasi)}
                        </span>
                      </p>
                      <p className="tabular-nums">
                        {p.metode_pembayaran} ·{' '}
                        {formatTanggalIndonesia(p.tanggal_bayar)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProofPreviewUrl(null);
                        setProofError('');
                        setSelectedPembayaran(p);
                      }}
                      className="luxury-btn-outline inline-flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold"
                    >
                      <ReceiptText className="h-3.5 w-3.5 text-[#C6A66B]" />
                      <span>
                        {p.status_verifikasi === 'sah' ? 'Kuitansi' : 'Detail'}
                      </span>
                    </button>
                  </div>
                </div>
              ))
            ))}

          {tab === 'tabungan' &&
            (loading ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="luxury-skeleton h-24 rounded-xl" />
                ))}
              </div>
            ) : pageTabungan.length === 0 ? (
              <EmptyState
                icon={Wallet}
                title="Tidak ada mutasi tabungan"
                description="Belum ada catatan setoran atau penarikan yang cocok dengan pencarian Anda."
              />
            ) : (
              pageTabungan.map((tx) => (
                <div key={tx.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#252822] dark:text-[#FFFDF8]">
                        {tx.nama_santri ?? `Santri #${tx.santri_id}`}
                      </p>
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
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold text-[#252822] tabular-nums dark:text-[#FFFDF8]">
                        {tx.jenis_transaksi === 'setoran' ? '+' : '-'}
                        {formatRupiah(Number(tx.nominal))}
                      </p>
                      <p className="text-[11px] text-[#5A5C52] tabular-nums dark:text-[#C9C2B0]">
                        Saldo {formatRupiah(Number(tx.saldo_baru))}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                    <span className="truncate">
                      {formatTanggalIndonesia(tx.tanggal_transaksi)} ·{' '}
                      {tx.keterangan || '-'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedTabungan(tx)}
                      className="luxury-btn-outline inline-flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-semibold"
                    >
                      <Eye className="h-3.5 w-3.5 text-[#C6A66B]" />
                      <span>Detail</span>
                    </button>
                  </div>
                </div>
              ))
            ))}

          {tab === 'pengiriman' &&
            (loading ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="luxury-skeleton h-24 rounded-xl" />
                ))}
              </div>
            ) : pageLogs.length === 0 ? (
              <EmptyState
                icon={Send}
                title="Belum ada log pengiriman"
                description="Riwayat pengiriman informasi tunggakan via WhatsApp akan muncul di sini."
              />
            ) : (
              pageLogs.map((l) => (
                <div key={l.id} className="p-4 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#252822] dark:text-[#FFFDF8]">
                        {l.nama_santri}{' '}
                        <span className="text-xs font-normal tabular-nums text-[#5A5C52] dark:text-[#C9C2B0]">
                          ({l.nomor_induk})
                        </span>
                      </p>
                      <p className="text-[#5A5C52] dark:text-[#C9C2B0]">
                        {l.jenis_tagihan} ·{' '}
                        {l.tipe_pesan === 'pengingat_otomatis'
                          ? 'Pengingat Jatuh Tempo'
                          : 'Informasi Bulanan'}
                      </p>
                    </div>
                    {l.status_kirim === 'terkirim' ? (
                      <span className="shrink-0 font-bold text-[#123D32] dark:text-[#C6A66B]">
                        Terkirim
                      </span>
                    ) : (
                      <span className="shrink-0 font-bold text-[#762F3B] dark:text-[#E89AA6]">
                        Gagal
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[#5A5C52] dark:text-[#C9C2B0]">
                    <span className="tabular-nums">
                      {l.no_wa_tujuan} · {formatTanggalIndonesia(l.dikirim_pada)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedLog(l)}
                      className="luxury-btn-outline inline-flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-semibold"
                    >
                      <Eye className="h-3.5 w-3.5 text-[#C6A66B]" />
                      <span>Detail</span>
                    </button>
                  </div>
                </div>
              ))
            ))}
        </div>

        <div className="hidden md:block overflow-x-auto">
          {tab === 'pembayaran' && (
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
                ) : pagePembayaran.length === 0 ? (
                  <tr>
                    <td colSpan={5}>
                      <EmptyState
                        icon={History}
                        title="Tidak ada riwayat pembayaran"
                        description="Belum ada transaksi pembayaran yang sesuai dengan filter atau pencarian Anda."
                      />
                    </td>
                  </tr>
                ) : (
                  pagePembayaran.map((p) => (
                    <tr
                      key={p.id}
                      className="hover:bg-[#F2ECE0]/45 transition-colors dark:hover:bg-[#16473A]/35"
                    >
                      <td className="px-5 py-3.5">
                        <p className="text-xs text-[#252822] tabular-nums dark:text-[#FFFDF8]">
                          {formatTanggalIndonesia(p.tanggal_bayar)}
                        </p>
                        <p className="text-xs font-bold text-[#123D32] tabular-nums dark:text-[#C6A66B]">
                          {p.nomor_kuitansi}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-bold text-[#252822] dark:text-[#FFFDF8]">
                          {p.nama_santri}
                        </p>
                        <p className="text-xs text-[#5A5C52] tabular-nums dark:text-[#C9C2B0]">
                          {p.nomor_induk} · {p.kelas}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-[#252822] dark:text-[#E5DCCB]">
                            {p.jenis_pembayaran}
                          </p>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              p.status_verifikasi === 'sah'
                                ? 'bg-[#194B3C]/12 text-[#123D32] dark:bg-[#194B3C]/40 dark:text-[#D5EFE4]'
                                : p.status_verifikasi === 'menunggu_verifikasi'
                                  ? 'bg-[#C6A66B]/20 text-[#8B6A2E] dark:text-[#E2C893]'
                                  : 'bg-[#762F3B]/15 text-[#762F3B] dark:text-[#E89AA6]'
                            }`}
                          >
                            {getStatusVerifikasiLabel(p.status_verifikasi)}
                          </span>
                        </div>
                        <p className="text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                          {p.metode_pembayaran} · {p.nama_petugas ?? 'Pengajuan Wali'}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-right font-bold text-[#123D32] tabular-nums dark:text-[#C6A66B]">
                        {formatRupiah(Number(p.nominal))}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setProofPreviewUrl(null);
                            setProofError('');
                            setSelectedPembayaran(p);
                          }}
                          className="luxury-btn-outline inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap"
                        >
                          <ReceiptText className="h-3.5 w-3.5 text-[#C6A66B]" />
                          <span>
                            {p.status_verifikasi === 'sah' ? 'Kuitansi' : 'Detail'}
                          </span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {tab === 'tabungan' && (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5DCCB] bg-[#F2ECE0]/80 text-[11px] font-bold uppercase tracking-wider text-[#123D32] dark:border-[#C6A66B]/20 dark:bg-[#0B261F] dark:text-[#C6A66B]">
                  <th className="px-5 py-3.5">Tanggal</th>
                  <th className="px-4 py-3.5">Santri</th>
                  <th className="px-4 py-3.5">Mutasi &amp; Keterangan</th>
                  <th className="px-4 py-3.5 text-right">Nominal &amp; Saldo</th>
                  <th className="px-5 py-3.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DCCB]/70 dark:divide-[#C6A66B]/15">
                {loading ? (
                  <TableRowsSkeleton rows={5} columns={5} />
                ) : pageTabungan.length === 0 ? (
                  <tr>
                    <td colSpan={5}>
                      <EmptyState
                        icon={Wallet}
                        title="Tidak ada mutasi tabungan"
                        description="Belum ada catatan setoran atau penarikan yang cocok dengan pencarian Anda."
                      />
                    </td>
                  </tr>
                ) : (
                  pageTabungan.map((tx) => (
                    <tr
                      key={tx.id}
                      className="hover:bg-[#F2ECE0]/45 transition-colors dark:hover:bg-[#16473A]/35"
                    >
                      <td className="px-5 py-3.5 text-xs text-[#5A5C52] tabular-nums whitespace-nowrap dark:text-[#C9C2B0]">
                        {formatTanggalIndonesia(tx.tanggal_transaksi)}
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-bold text-[#252822] dark:text-[#FFFDF8]">
                          {tx.nama_santri ?? `Santri #${tx.santri_id}`}
                        </p>
                        <p className="text-xs text-[#5A5C52] tabular-nums dark:text-[#C9C2B0]">
                          {tx.nomor_induk ?? '-'}
                        </p>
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
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <p className="font-bold text-[#252822] tabular-nums dark:text-[#FFFDF8]">
                          {tx.jenis_transaksi === 'setoran' ? '+' : '-'}
                          {formatRupiah(Number(tx.nominal))}
                        </p>
                        <p className="text-xs text-[#5A5C52] tabular-nums dark:text-[#C9C2B0]">
                          Saldo {formatRupiah(Number(tx.saldo_baru))}
                        </p>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedTabungan(tx)}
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
          )}

          {tab === 'pengiriman' && (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5DCCB] bg-[#F2ECE0]/80 text-[11px] font-bold uppercase tracking-wider text-[#123D32] dark:border-[#C6A66B]/20 dark:bg-[#0B261F] dark:text-[#C6A66B]">
                  <th className="px-5 py-3.5">Waktu</th>
                  <th className="px-4 py-3.5">Santri &amp; Tagihan</th>
                  <th className="px-4 py-3.5">Nomor WA &amp; Tipe</th>
                  <th className="px-4 py-3.5">Status Kirim</th>
                  <th className="px-5 py-3.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DCCB]/70 dark:divide-[#C6A66B]/15">
                {loading ? (
                  <TableRowsSkeleton rows={5} columns={5} />
                ) : pageLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5}>
                      <EmptyState
                        icon={Send}
                        title="Belum ada log pengiriman"
                        description="Riwayat pengiriman informasi tunggakan via WhatsApp akan muncul di sini."
                      />
                    </td>
                  </tr>
                ) : (
                  pageLogs.map((l) => (
                    <tr
                      key={l.id}
                      className="hover:bg-[#F2ECE0]/45 transition-colors dark:hover:bg-[#16473A]/35"
                    >
                      <td className="px-5 py-3.5 text-xs text-[#5A5C52] tabular-nums whitespace-nowrap dark:text-[#C9C2B0]">
                        {formatTanggalIndonesia(l.dikirim_pada)}
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-bold text-[#252822] dark:text-[#FFFDF8]">
                          {l.nama_santri}{' '}
                          <span className="text-xs font-normal tabular-nums text-[#5A5C52] dark:text-[#C9C2B0]">
                            ({l.nomor_induk})
                          </span>
                        </p>
                        <p className="text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                          {l.jenis_tagihan}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="text-xs font-semibold tabular-nums text-[#252822] dark:text-[#FFFDF8]">
                          {l.no_wa_tujuan}
                        </p>
                        <p className="text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                          {l.tipe_pesan === 'pengingat_otomatis'
                            ? 'Pengingat Jatuh Tempo'
                            : 'Informasi Bulanan'}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        {l.status_kirim === 'terkirim' ? (
                          <span className="font-bold text-[#123D32] dark:text-[#C6A66B]">
                            Terkirim
                          </span>
                        ) : (
                          <div>
                            <span className="font-bold text-[#762F3B] dark:text-[#E89AA6]">
                              Gagal
                            </span>
                            {l.catatan_error && (
                              <p className="text-[#5A5C52] dark:text-[#C9C2B0]">
                                {l.catatan_error}
                              </p>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedLog(l)}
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
          )}
        </div>

        <DataPagination
          page={currentPage}
          pageSize={PAGE_SIZE}
          totalItems={totalCount}
          onPageChange={setPage}
        />
      </section>

      {/* Modal Detail Transaksi & Kuitansi Pembayaran */}
      <ModalDrawer
        open={selectedPembayaran !== null}
        onClose={() => {
          setSelectedPembayaran(null);
          setProofPreviewUrl(null);
          setProofError('');
        }}
        title="Detail Transaksi & Verifikasi"
        subtitle={
          selectedPembayaran
            ? `No. Referensi ${selectedPembayaran.nomor_kuitansi}`
            : undefined
        }
        variant="modal"
      >
        {selectedPembayaran && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#C6A66B]/55 bg-[#123D32] p-4 text-[#FFFDF8]">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[#C6A66B]">
                  Nominal Pembayaran
                </p>
                <span className="rounded bg-[#FFFDF8]/15 px-2 py-0.5 text-[11px] font-bold">
                  {getStatusVerifikasiLabel(selectedPembayaran.status_verifikasi)}
                </span>
              </div>
              <p className="mt-1 text-2xl font-bold text-[#FFFDF8] tabular-nums">
                {formatRupiah(Number(selectedPembayaran.nominal))}
              </p>
            </div>

            <dl className="divide-y divide-[#E5DCCB]/70 text-xs dark:divide-[#C6A66B]/15">
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="shrink-0 text-[#5A5C52] dark:text-[#C9C2B0]">
                  Santri
                </dt>
                <dd className="text-right font-bold text-[#252822] dark:text-[#FFFDF8]">
                  {selectedPembayaran.nama_santri} (
                  {selectedPembayaran.nomor_induk})
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="shrink-0 text-[#5A5C52] dark:text-[#C9C2B0]">
                  Kelas
                </dt>
                <dd className="text-right font-semibold text-[#252822] dark:text-[#FFFDF8]">
                  {selectedPembayaran.kelas}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="shrink-0 text-[#5A5C52] dark:text-[#C9C2B0]">
                  Jenis &amp; Metode
                </dt>
                <dd className="text-right font-semibold text-[#252822] dark:text-[#FFFDF8]">
                  {selectedPembayaran.jenis_pembayaran} ·{' '}
                  {selectedPembayaran.metode_pembayaran}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="shrink-0 text-[#5A5C52] dark:text-[#C9C2B0]">
                  Tanggal Bayar
                </dt>
                <dd className="text-right tabular-nums text-[#252822] dark:text-[#FFFDF8]">
                  {formatTanggalIndonesia(selectedPembayaran.tanggal_bayar)}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="shrink-0 text-[#5A5C52] dark:text-[#C9C2B0]">
                  Status Verifikasi
                </dt>
                <dd className="text-right font-bold text-[#252822] dark:text-[#FFFDF8]">
                  {getStatusVerifikasiLabel(selectedPembayaran.status_verifikasi)}
                </dd>
              </div>
              {selectedPembayaran.catatan_wali && (
                <div className="flex justify-between gap-4 py-2.5">
                  <dt className="shrink-0 text-[#5A5C52] dark:text-[#C9C2B0]">
                    Catatan Wali
                  </dt>
                  <dd className="text-right text-[#252822] dark:text-[#FFFDF8]">
                    {selectedPembayaran.catatan_wali}
                  </dd>
                </div>
              )}
              {selectedPembayaran.alasan_penolakan && (
                <div className="flex justify-between gap-4 py-2.5">
                  <dt className="shrink-0 text-[#762F3B] dark:text-[#E89AA6]">
                    Alasan Penolakan
                  </dt>
                  <dd className="text-right font-semibold text-[#762F3B] dark:text-[#E89AA6]">
                    {selectedPembayaran.alasan_penolakan}
                  </dd>
                </div>
              )}
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="shrink-0 text-[#5A5C52] dark:text-[#C9C2B0]">
                  Pencatat
                </dt>
                <dd className="text-right text-[#252822] dark:text-[#FFFDF8]">
                  {selectedPembayaran.nama_petugas ?? 'Pengajuan Wali Santri'}
                </dd>
              </div>
            </dl>

            {selectedPembayaran.bukti_transfer && (
              <div className="space-y-2 rounded-xl border border-[#E5DCCB] bg-[#F8F5ED] p-3 text-xs dark:border-[#C6A66B]/20 dark:bg-[#0B261F]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#123D32] dark:text-[#C6A66B]">
                    Lampiran Bukti Transfer
                  </span>
                  {!proofPreviewUrl && (
                    <button
                      type="button"
                      disabled={proofLoading}
                      onClick={() => {
                        setProofLoading(true);
                        setProofError('');
                        void getPembayaranProofUrl(selectedPembayaran.id)
                          .then((url) => setProofPreviewUrl(url))
                          .catch((err) =>
                            setProofError(
                              err instanceof Error
                                ? err.message
                                : 'Gagal membuka bukti transfer.'
                            )
                          )
                          .finally(() => setProofLoading(false));
                      }}
                      className="luxury-btn-outline rounded-lg px-2.5 py-1 text-xs font-semibold"
                    >
                      {proofLoading ? 'Memuat...' : 'Lihat Bukti'}
                    </button>
                  )}
                </div>
                {proofError && (
                  <p className="text-[#762F3B] dark:text-[#E89AA6]">
                    {proofError}
                  </p>
                )}
                {proofPreviewUrl &&
                  (/\.pdf(\?|$)/i.test(proofPreviewUrl) ? (
                    <a
                      href={proofPreviewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex font-bold text-primary underline"
                    >
                      Buka Dokumen Bukti Transfer (PDF)
                    </a>
                  ) : (
                    <img
                      src={proofPreviewUrl}
                      alt={`Bukti transfer ${selectedPembayaran.nomor_kuitansi}`}
                      className="max-h-60 w-full rounded-lg border border-border object-contain bg-background"
                    />
                  ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5DCCB] pt-4 dark:border-[#C6A66B]/20">
              <div className="flex items-center gap-2">
                {selectedPembayaran.status_verifikasi === 'sah' && (
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="luxury-btn-outline inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold"
                  >
                    <Printer className="h-3.5 w-3.5 text-[#C6A66B]" />
                    <span>Cetak Kuitansi</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const id = selectedPembayaran.santri_id;
                    setSelectedPembayaran(null);
                    setProofPreviewUrl(null);
                    openSantriDetail(id);
                  }}
                  className="luxury-btn-outline inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold"
                >
                  <User className="h-3.5 w-3.5 text-[#C6A66B]" />
                  <span>Profil Santri</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedPembayaran(null);
                  setProofPreviewUrl(null);
                }}
                className="luxury-btn-emerald rounded-xl px-4 py-2 text-xs font-bold"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </ModalDrawer>

      {/* Modal Detail Mutasi Tabungan */}
      <ModalDrawer
        open={selectedTabungan !== null}
        onClose={() => setSelectedTabungan(null)}
        title="Detail Mutasi Tabungan"
        subtitle={
          selectedTabungan
            ? `${selectedTabungan.nama_santri ?? `Santri #${selectedTabungan.santri_id}`} (${selectedTabungan.nomor_induk ?? '-'})`
            : undefined
        }
        variant="modal"
      >
        {selectedTabungan && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#C6A66B]/55 bg-[#123D32] p-4 text-[#FFFDF8]">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#C6A66B]">
                  {selectedTabungan.jenis_transaksi === 'setoran'
                    ? 'Setoran Tabungan'
                    : 'Penarikan Tabungan'}
                </span>
                <span className="tabular-nums text-[#E5DCCB]">
                  {formatTanggalIndonesia(selectedTabungan.tanggal_transaksi)}
                </span>
              </div>
              <p className="mt-1.5 text-2xl font-bold text-[#FFFDF8] tabular-nums">
                {selectedTabungan.jenis_transaksi === 'setoran' ? '+' : '-'}
                {formatRupiah(Number(selectedTabungan.nominal))}
              </p>
            </div>

            <dl className="divide-y divide-[#E5DCCB]/70 text-xs dark:divide-[#C6A66B]/15">
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#5A5C52] dark:text-[#C9C2B0]">
                  Saldo Sebelumnya
                </dt>
                <dd className="text-[#252822] tabular-nums dark:text-[#FFFDF8]">
                  {formatRupiah(Number(selectedTabungan.saldo_sebelumnya))}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#5A5C52] dark:text-[#C9C2B0]">
                  Saldo Terbaru
                </dt>
                <dd className="font-bold text-[#123D32] tabular-nums dark:text-[#C6A66B]">
                  {formatRupiah(Number(selectedTabungan.saldo_baru))}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#5A5C52] dark:text-[#C9C2B0]">
                  Keterangan
                </dt>
                <dd className="text-right font-semibold text-[#252822] dark:text-[#FFFDF8]">
                  {selectedTabungan.keterangan || '-'}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#5A5C52] dark:text-[#C9C2B0]">
                  Petugas Pencatat
                </dt>
                <dd className="text-[#252822] dark:text-[#FFFDF8]">
                  {selectedTabungan.nama_petugas || 'Staf Administrasi'}
                </dd>
              </div>
            </dl>

            <div className="flex items-center justify-between gap-2 border-t border-[#E5DCCB] pt-4 dark:border-[#C6A66B]/20">
              <button
                type="button"
                onClick={() => {
                  const id = selectedTabungan.santri_id;
                  setSelectedTabungan(null);
                  openSantriDetail(id);
                }}
                className="luxury-btn-outline inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold"
              >
                <User className="h-3.5 w-3.5 text-[#C6A66B]" />
                <span>Profil Santri</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedTabungan(null)}
                className="luxury-btn-emerald rounded-xl px-4 py-2 text-xs font-bold"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </ModalDrawer>

      {/* Modal Detail Log Pengiriman WA */}
      <ModalDrawer
        open={selectedLog !== null}
        onClose={() => setSelectedLog(null)}
        title="Detail Log Pengiriman Informasi WA"
        subtitle={
          selectedLog
            ? `${selectedLog.nama_santri} (${selectedLog.nomor_induk})`
            : undefined
        }
        variant="modal"
      >
        {selectedLog && (
          <div className="space-y-4">
            <dl className="divide-y divide-[#E5DCCB]/70 text-xs dark:divide-[#C6A66B]/15">
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#5A5C52] dark:text-[#C9C2B0]">
                  Waktu Kirim
                </dt>
                <dd className="tabular-nums text-[#252822] dark:text-[#FFFDF8]">
                  {formatTanggalIndonesia(selectedLog.dikirim_pada)}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#5A5C52] dark:text-[#C9C2B0]">
                  Tagihan Terkait
                </dt>
                <dd className="font-semibold text-[#252822] dark:text-[#FFFDF8]">
                  {selectedLog.jenis_tagihan}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#5A5C52] dark:text-[#C9C2B0]">
                  Nomor WA Tujuan
                </dt>
                <dd className="tabular-nums font-semibold text-[#252822] dark:text-[#FFFDF8]">
                  {selectedLog.no_wa_tujuan}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#5A5C52] dark:text-[#C9C2B0]">
                  Status Pengiriman
                </dt>
                <dd>
                  {selectedLog.status_kirim === 'terkirim' ? (
                    <span className="font-bold text-[#123D32] dark:text-[#C6A66B]">
                      Terkirim
                    </span>
                  ) : (
                    <span className="font-bold text-[#762F3B] dark:text-[#E89AA6]">
                      Gagal ({selectedLog.catatan_error || 'Perlu perbaikan kontak'})
                    </span>
                  )}
                </dd>
              </div>
            </dl>

            <div className="luxury-surface-soft rounded-xl p-3.5 text-xs">
              <p className="font-bold text-[#123D32] dark:text-[#C6A66B]">
                Isi Pesan yang Dikirim
              </p>
              <p className="mt-1.5 leading-relaxed text-[#252822] dark:text-[#F8F5ED]">
                {selectedLog.isi_pesan}
              </p>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-[#E5DCCB] pt-4 dark:border-[#C6A66B]/20">
              <button
                type="button"
                onClick={() => {
                  const id = selectedLog.santri_id;
                  setSelectedLog(null);
                  openSantriDetail(id);
                }}
                className="luxury-btn-outline inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold"
              >
                <User className="h-3.5 w-3.5 text-[#C6A66B]" />
                <span>Profil Santri</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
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
