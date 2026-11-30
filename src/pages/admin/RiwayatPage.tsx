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
  formatRupiah,
  formatTanggalIndonesia,
} from '../../utils/sipondokLogic';

type RiwayatTab = 'pembayaran' | 'tabungan' | 'pengiriman';
const PAGE_SIZE = 7;

export function RiwayatPage() {
  const {
    listPembayaran,
    listTunggakanLogs,
    listSantri,
    getTabunganRiwayat,
    openSantriDetail,
  } = useSipondokData();

  const [tab, setTab] = useState<RiwayatTab>('pembayaran');
  const [pembayaran, setPembayaran] = useState<PembayaranRow[]>([]);
  const [tabunganTx, setTabunganTx] = useState<TabunganTxRow[]>([]);
  const [logs, setLogs] = useState<LogPengirimanRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [query, setQuery] = useState('');
  const [subFilter, setSubFilter] = useState('semua');
  const [page, setPage] = useState(1);

  const [selectedPembayaran, setSelectedPembayaran] =
    useState<PembayaranRow | null>(null);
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

        // Ambil mutasi tabungan per santri secara paralel dari Supabase PostgreSQL
        const txBatches = await Promise.all(
          sRows.slice(0, 30).map((s) => getTabunganRiwayat(s.id))
        );
        const flatTx = txBatches
          .flat()
          .sort((a, b) => b.id - a.id);

        if (!active) return;
        setPembayaran(pRows);
        setLogs(lRows);
        setTabunganTx(flatTx);
      } catch (err) {
        if (active) {
          setErrorMsg(
            err instanceof Error ? err.message : 'Gagal memuat riwayat aktivitas.'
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

  const filteredPembayaran = pembayaran.filter((p) => {
    const matchQ =
      !term ||
      p.nama_santri.toLowerCase().includes(term) ||
      p.nomor_induk.toLowerCase().includes(term) ||
      p.nomor_kuitansi.toLowerCase().includes(term) ||
      p.jenis_pembayaran.toLowerCase().includes(term);
    const matchF =
      subFilter === 'semua' || p.metode_pembayaran === subFilter;
    return matchQ && matchF;
  });

  const filteredTabungan = tabunganTx.filter((tx) => {
    const matchQ =
      !term ||
      (tx.nama_santri ?? '').toLowerCase().includes(term) ||
      (tx.nomor_induk ?? '').toLowerCase().includes(term) ||
      (tx.keterangan ?? '').toLowerCase().includes(term);
    const matchF =
      subFilter === 'semua' || tx.jenis_transaksi === subFilter;
    return matchQ && matchF;
  });

  const filteredLogs = logs.filter((l) => {
    const matchQ =
      !term ||
      l.nama_santri.toLowerCase().includes(term) ||
      l.nomor_induk.toLowerCase().includes(term) ||
      l.no_wa_tujuan.toLowerCase().includes(term);
    const matchF = subFilter === 'semua' || l.status_kirim === subFilter;
    return matchQ && matchF;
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
    <div className="space-y-6">
      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 p-4 sm:p-5 space-y-4 dark:border-slate-800">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Riwayat Terpadu Administrasi Pondok
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Telusuri seluruh catatan pembayaran sah, mutasi tabungan santri, dan log pengiriman info tunggakan.
              </p>
            </div>

            <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 w-full sm:w-auto dark:bg-slate-800">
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
                    className={`inline-flex items-center justify-center gap-1 sm:gap-1.5 rounded-md px-1.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-medium transition-colors ${
                      tab === item.id
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    <Icon className="hidden min-[420px]:inline-block h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative flex-1 min-w-0">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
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
                placeholder="Cari NIS, nama santri, nomor kuitansi, atau keterangan..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-2.5 pl-9 pr-4 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <select
              aria-label="Filter riwayat"
              value={subFilter}
              onChange={(e) => {
                setSubFilter(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-auto rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-700 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="semua">Semua Kategori</option>
              {tab === 'pembayaran' && (
                <>
                  <option value="Tunai">Metode: Tunai</option>
                  <option value="Virtual Account BSI">
                    Metode: Virtual Account BSI
                  </option>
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
        <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
          {tab === 'pembayaran' && (
            loading ? (
              <div className="p-4 space-y-3 animate-pulse">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-24 rounded-lg bg-slate-100 dark:bg-slate-800"
                  />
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
                      onClick={() => setSelectedPembayaran(p)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <ReceiptText className="h-3.5 w-3.5" />
                      <span>Kuitansi</span>
                    </button>
                  </div>
                </div>
              ))
            )
          )}

          {tab === 'tabungan' && (
            loading ? (
              <div className="p-4 space-y-3 animate-pulse">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-24 rounded-lg bg-slate-100 dark:bg-slate-800"
                  />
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
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {tx.nama_santri ?? `Santri #${tx.santri_id}`}
                      </p>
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
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono text-sm font-bold text-slate-900 tabular-nums dark:text-white">
                        {tx.jenis_transaksi === 'setoran' ? '+' : '-'}
                        {formatRupiah(Number(tx.nominal))}
                      </p>
                      <p className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                        Saldo {formatRupiah(Number(tx.saldo_baru))}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="truncate">
                      {formatTanggalIndonesia(tx.tanggal_transaksi)} ·{' '}
                      {tx.keterangan || '-'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedTabungan(tx)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Detail</span>
                    </button>
                  </div>
                </div>
              ))
            )
          )}

          {tab === 'pengiriman' && (
            loading ? (
              <div className="p-4 space-y-3 animate-pulse">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-24 rounded-lg bg-slate-100 dark:bg-slate-800"
                  />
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
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {l.nama_santri}{' '}
                        <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                          ({l.nomor_induk})
                        </span>
                      </p>
                      <p className="text-slate-500 dark:text-slate-400">
                        {l.jenis_tagihan} ·{' '}
                        {l.tipe_pesan === 'pengingat_otomatis'
                          ? 'Pengingat Jatuh Tempo'
                          : 'Informasi Bulanan'}
                      </p>
                    </div>
                    {l.status_kirim === 'terkirim' ? (
                      <span className="shrink-0 font-semibold text-emerald-700 dark:text-emerald-400">
                        Terkirim
                      </span>
                    ) : (
                      <span className="shrink-0 font-semibold text-rose-700 dark:text-rose-400">
                        Gagal
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-slate-500 dark:text-slate-400">
                    <span className="font-mono tabular-nums">
                      {l.no_wa_tujuan} · {formatTanggalIndonesia(l.dikirim_pada)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedLog(l)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Detail</span>
                    </button>
                  </div>
                </div>
              ))
            )
          )}
        </div>

        <div className="hidden md:block overflow-x-auto">
          {tab === 'pembayaran' && (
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
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-5 py-3">
                        <p className="text-xs text-slate-700 tabular-nums dark:text-slate-300">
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
                          {p.nomor_induk} · {p.kelas}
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
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedPembayaran(p)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          <ReceiptText className="h-3.5 w-3.5" />
                          <span>Kuitansi</span>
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
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                  <th className="px-5 py-3">Tanggal</th>
                  <th className="px-4 py-3">Santri</th>
                  <th className="px-4 py-3">Mutasi &amp; Keterangan</th>
                  <th className="px-4 py-3 text-right">Nominal &amp; Saldo</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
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
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-5 py-3 text-xs text-slate-600 tabular-nums whitespace-nowrap dark:text-slate-400">
                        {formatTanggalIndonesia(tx.tanggal_transaksi)}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {tx.nama_santri ?? `Santri #${tx.santri_id}`}
                        </p>
                        <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                          {tx.nomor_induk ?? '-'}
                        </p>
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
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <p className="font-mono font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                          {tx.jenis_transaksi === 'setoran' ? '+' : '-'}
                          {formatRupiah(Number(tx.nominal))}
                        </p>
                        <p className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                          Saldo {formatRupiah(Number(tx.saldo_baru))}
                        </p>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedTabungan(tx)}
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
          )}

          {tab === 'pengiriman' && (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                  <th className="px-5 py-3">Waktu</th>
                  <th className="px-4 py-3">Santri &amp; Tagihan</th>
                  <th className="px-4 py-3">Nomor WA &amp; Tipe</th>
                  <th className="px-4 py-3">Status Kirim</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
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
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-5 py-3 text-xs text-slate-600 tabular-nums whitespace-nowrap dark:text-slate-400">
                        {formatTanggalIndonesia(l.dikirim_pada)}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {l.nama_santri}{' '}
                          <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                            ({l.nomor_induk})
                          </span>
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {l.jenis_tagihan}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-mono text-xs text-slate-800 dark:text-slate-200">
                          {l.no_wa_tujuan}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {l.tipe_pesan === 'pengingat_otomatis'
                            ? 'Pengingat Jatuh Tempo'
                            : 'Informasi Bulanan'}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {l.status_kirim === 'terkirim' ? (
                          <span className="font-medium text-emerald-700 dark:text-emerald-400">
                            Terkirim
                          </span>
                        ) : (
                          <div>
                            <span className="font-medium text-rose-700 dark:text-rose-400">
                              Gagal
                            </span>
                            {l.catatan_error && (
                              <p className="text-slate-500 dark:text-slate-400">
                                {l.catatan_error}
                              </p>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedLog(l)}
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
        onClose={() => setSelectedPembayaran(null)}
        title="Detail Transaksi & Kuitansi"
        subtitle={
          selectedPembayaran
            ? `No. Kuitansi ${selectedPembayaran.nomor_kuitansi}`
            : undefined
        }
        variant="modal"
      >
        {selectedPembayaran && (
          <div className="space-y-4">
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-800/60 dark:bg-emerald-950/30">
              <p className="text-xs text-emerald-800 dark:text-emerald-300">
                Nominal Pembayaran
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-emerald-950 tabular-nums dark:text-white">
                {formatRupiah(Number(selectedPembayaran.nominal))}
              </p>
            </div>

            <dl className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="shrink-0 text-slate-500 dark:text-slate-400">Santri</dt>
                <dd className="text-right font-medium text-slate-900 dark:text-slate-100">
                  {selectedPembayaran.nama_santri} ({selectedPembayaran.nomor_induk})
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="shrink-0 text-slate-500 dark:text-slate-400">Kelas</dt>
                <dd className="text-right font-medium text-slate-900 dark:text-slate-100">
                  {selectedPembayaran.kelas}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="shrink-0 text-slate-500 dark:text-slate-400">
                  Jenis &amp; Metode
                </dt>
                <dd className="text-right font-medium text-slate-900 dark:text-slate-100">
                  {selectedPembayaran.jenis_pembayaran} ·{' '}
                  {selectedPembayaran.metode_pembayaran}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="shrink-0 text-slate-500 dark:text-slate-400">
                  Tanggal Bayar
                </dt>
                <dd className="text-right tabular-nums text-slate-900 dark:text-slate-100">
                  {formatTanggalIndonesia(selectedPembayaran.tanggal_bayar)}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="shrink-0 text-slate-500 dark:text-slate-400">
                  Petugas Pencatat
                </dt>
                <dd className="text-right text-slate-900 dark:text-slate-100">
                  {selectedPembayaran.nama_petugas ?? 'Sistem / Staf Admin'}
                </dd>
              </div>
            </dl>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Cetak Kuitansi</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const id = selectedPembayaran.santri_id;
                    setSelectedPembayaran(null);
                    openSantriDetail(id);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <User className="h-3.5 w-3.5" />
                  <span>Profil Santri</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPembayaran(null)}
                className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 transition-colors"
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
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/60">
              <div className="flex items-center justify-between text-xs">
                <span
                  className={`font-semibold ${
                    selectedTabungan.jenis_transaksi === 'setoran'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {selectedTabungan.jenis_transaksi === 'setoran'
                    ? 'Setoran Tabungan'
                    : 'Penarikan Tabungan'}
                </span>
                <span className="tabular-nums text-slate-500 dark:text-slate-400">
                  {formatTanggalIndonesia(selectedTabungan.tanggal_transaksi)}
                </span>
              </div>
              <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
                {selectedTabungan.jenis_transaksi === 'setoran' ? '+' : '-'}
                {formatRupiah(Number(selectedTabungan.nominal))}
              </p>
            </div>

            <dl className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500 dark:text-slate-400">
                  Saldo Sebelumnya
                </dt>
                <dd className="font-mono text-slate-800 tabular-nums dark:text-slate-200">
                  {formatRupiah(Number(selectedTabungan.saldo_sebelumnya))}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500 dark:text-slate-400">
                  Saldo Terbaru
                </dt>
                <dd className="font-mono font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                  {formatRupiah(Number(selectedTabungan.saldo_baru))}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500 dark:text-slate-400">
                  Keterangan
                </dt>
                <dd className="text-right font-medium text-slate-900 dark:text-slate-100">
                  {selectedTabungan.keterangan || '-'}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500 dark:text-slate-400">
                  Petugas Pencatat
                </dt>
                <dd className="text-slate-900 dark:text-slate-100">
                  {selectedTabungan.nama_petugas || 'Staf Administrasi'}
                </dd>
              </div>
            </dl>

            <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  const id = selectedTabungan.santri_id;
                  setSelectedTabungan(null);
                  openSantriDetail(id);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <User className="h-3.5 w-3.5" />
                <span>Profil Santri</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedTabungan(null)}
                className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 transition-colors"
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
            <dl className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500 dark:text-slate-400">
                  Waktu Kirim
                </dt>
                <dd className="tabular-nums text-slate-900 dark:text-slate-100">
                  {formatTanggalIndonesia(selectedLog.dikirim_pada)}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500 dark:text-slate-400">
                  Tagihan Terkait
                </dt>
                <dd className="font-medium text-slate-900 dark:text-slate-100">
                  {selectedLog.jenis_tagihan}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500 dark:text-slate-400">
                  Nomor WA Tujuan
                </dt>
                <dd className="font-mono text-slate-900 dark:text-slate-100">
                  {selectedLog.no_wa_tujuan}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500 dark:text-slate-400">
                  Status Pengiriman
                </dt>
                <dd>
                  {selectedLog.status_kirim === 'terkirim' ? (
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      Terkirim
                    </span>
                  ) : (
                    <span className="font-semibold text-rose-700 dark:text-rose-400">
                      Gagal ({selectedLog.catatan_error || 'Perlu perbaikan kontak'})
                    </span>
                  )}
                </dd>
              </div>
            </dl>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-800/60">
              <p className="font-medium text-slate-600 dark:text-slate-300">
                Isi Pesan yang Dikirim
              </p>
              <p className="mt-1.5 leading-relaxed text-slate-800 dark:text-slate-200">
                {selectedLog.isi_pesan}
              </p>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  const id = selectedLog.santri_id;
                  setSelectedLog(null);
                  openSantriDetail(id);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <User className="h-3.5 w-3.5" />
                <span>Profil Santri</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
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
