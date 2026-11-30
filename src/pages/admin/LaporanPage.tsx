import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Download,
  FileBarChart2,
  Printer,
  ReceiptText,
  Users,
  Wallet,
} from 'lucide-react';
import { EmptyState } from '../../components/ui/EmptyState';
import { KpiGridSkeleton } from '../../components/ui/LoadingSkeleton';
import { PaymentArrearsChart } from '../../components/ui/PaymentArrearsChart';
import { useToast } from '../../components/ui/ToastProvider';
import { useSipondokData } from '../../context/SipondokDataContext';
import type {
  AdminDashboardStats,
  PembayaranRow,
  TunggakanRow,
} from '../../types/sipondok';
import {
  buildMonthlyPaymentArrearsSeries,
  formatRupiah,
  formatTanggalIndonesia,
} from '../../utils/sipondokLogic';

export function LaporanPage() {
  const {
    getDashboard,
    listPembayaran,
    listTunggakan,
  } = useSipondokData();
  const { showToast } = useToast();

  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [pembayaranList, setPembayaranList] = useState<PembayaranRow[]>([]);
  const [tunggakanList, setTunggakanList] = useState<TunggakanRow[]>([]);
  const [metodeFilter, setMetodeFilter] = useState<
    'semua' | 'Tunai' | 'Virtual Account BSI'
  >('semua');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  async function loadReport() {
    setLoading(true);
    setErrorMsg('');
    try {
      const [dash, payRows, tagRows] = await Promise.all([
        getDashboard(),
        listPembayaran(),
        listTunggakan(),
      ]);
      setStats(dash.stats);
      setPembayaranList(payRows);
      setTunggakanList(tagRows);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memuat data laporan.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadReport();
  }, []);

  const monthlyChartData = useMemo(
    () => buildMonthlyPaymentArrearsSeries(pembayaranList, tunggakanList, 6),
    [pembayaranList, tunggakanList]
  );

  const filteredPembayaran = useMemo(() => {
    return pembayaranList.filter(
      (p) =>
        p.status_verifikasi === 'sah' &&
        (metodeFilter === 'semua' || p.metode_pembayaran === metodeFilter)
    );
  }, [pembayaranList, metodeFilter]);

  const rekapMetode = useMemo(() => {
    const sah = pembayaranList.filter((p) => p.status_verifikasi === 'sah');
    const tunai = sah.filter((p) => p.metode_pembayaran === 'Tunai');
    const vaBsi = sah.filter(
      (p) => p.metode_pembayaran === 'Virtual Account BSI'
    );
    return {
      tunaiCount: tunai.length,
      tunaiTotal: tunai.reduce((acc, p) => acc + Number(p.nominal), 0),
      vaCount: vaBsi.length,
      vaTotal: vaBsi.reduce((acc, p) => acc + Number(p.nominal), 0),
    };
  }, [pembayaranList]);

  const rekapJenisTagihan = useMemo(() => {
    const map = new Map<
      string,
      { jenis: string; jumlah: number; totalTagihan: number; sisa: number }
    >();
    for (const t of tunggakanList) {
      const prev = map.get(t.jenis_tagihan) ?? {
        jenis: t.jenis_tagihan,
        jumlah: 0,
        totalTagihan: 0,
        sisa: 0,
      };
      prev.jumlah += 1;
      prev.totalTagihan += Number(t.nominal_tagihan);
      prev.sisa += Number(t.sisa_nominal);
      map.set(t.jenis_tagihan, prev);
    }
    return Array.from(map.values());
  }, [tunggakanList]);

  function handleExportCsv() {
    const header = [
      'No Kuitansi',
      'Tanggal Bayar',
      'NIS',
      'Nama Santri',
      'Kelas',
      'Jenis Pembayaran',
      'Metode',
      'Nominal',
    ];
    const lines = filteredPembayaran.map((p) =>
      [
        p.nomor_kuitansi,
        p.tanggal_bayar,
        p.nomor_induk,
        `"${p.nama_santri.replace(/"/g, '""')}"`,
        `"${p.kelas.replace(/"/g, '""')}"`,
        `"${p.jenis_pembayaran.replace(/"/g, '""')}"`,
        `"${p.metode_pembayaran}"`,
        String(Number(p.nominal)),
      ].join(',')
    );
    const csv = [header.join(','), ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `laporan-pembayaran-sipondok-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);

    showToast({
      variant: 'success',
      title: 'Laporan CSV Diunduh',
      message: `${filteredPembayaran.length} baris transaksi berhasil diekspor.`,
    });
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <KpiGridSkeleton count={4} />
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div
        role="alert"
        className="flex items-start justify-between gap-4 rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-900 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200"
      >
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-700 dark:text-rose-400" />
          <div>
            <p className="font-semibold">Gagal Memuat Laporan</p>
            <p className="mt-1 text-xs">{errorMsg}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadReport()}
          className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-900 hover:bg-rose-100 dark:border-rose-700 dark:bg-slate-900 dark:text-rose-200"
        >
          Coba Lagi
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Action Header */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Rekapitulasi Keuangan &amp; Administrasi Pondok
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Ringkasan pembayaran tunai, Virtual Account BSI, posisi tunggakan, dan saldo tabungan santri.
          </p>
        </div>
        <div className="no-print flex flex-wrap items-center gap-2 w-full sm:w-auto shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredPembayaran.length === 0}
            className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Unduh CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-800 transition-colors"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Cetak Laporan</span>
          </button>
        </div>
      </div>

      {/* 4 Metrik Rekap */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Total Santri Aktif</span>
            <Users className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
            {stats?.total_aktif ?? 0}{' '}
            <span className="text-xs font-normal text-slate-500">
              / {stats?.total_santri ?? 0}
            </span>
          </p>
        </div>

        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Realisasi Pembayaran Sah</span>
            <ReceiptText className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
          </div>
          <p className="mt-2 truncate font-mono text-xl sm:text-2xl font-bold text-emerald-800 tabular-nums dark:text-emerald-400">
            {formatRupiah(stats?.total_pembayaran_sah ?? 0)}
          </p>
        </div>

        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Sisa Tunggakan Aktif</span>
            <FileBarChart2 className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="mt-2 truncate font-mono text-xl sm:text-2xl font-bold text-amber-700 tabular-nums dark:text-amber-400">
            {formatRupiah(stats?.total_sisa_tunggakan ?? 0)}
          </p>
        </div>

        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Total Saldo Tabungan</span>
            <Wallet className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
          </div>
          <p className="mt-2 truncate font-mono text-xl sm:text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
            {formatRupiah(stats?.total_saldo_tabungan ?? 0)}
          </p>
        </div>
      </div>

      {/* Grafik & Rekap Kanal Pembayaran */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-8 min-w-0">
          <PaymentArrearsChart
            data={monthlyChartData}
            isPreviewData={false}
          />
        </div>

        <section className="xl:col-span-4 min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Penerimaan per Metode
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Distribusi pembayaran tunai kantor dan Virtual Account BSI.
            </p>
          </div>

          <div className="space-y-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Pembayaran Tunai
                </span>
                <span className="font-mono text-slate-500 tabular-nums dark:text-slate-400">
                  {rekapMetode.tunaiCount} trx
                </span>
              </div>
              <p className="mt-1 font-mono text-lg font-bold text-emerald-800 tabular-nums dark:text-emerald-400">
                {formatRupiah(rekapMetode.tunaiTotal)}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Virtual Account BSI
                </span>
                <span className="font-mono text-slate-500 tabular-nums dark:text-slate-400">
                  {rekapMetode.vaCount} trx
                </span>
              </div>
              <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums dark:text-white">
                {formatRupiah(rekapMetode.vaTotal)}
              </p>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
            <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Posisi Tagihan per Jenis
            </h4>
            <ul className="mt-2.5 space-y-2 text-xs">
              {rekapJenisTagihan.map((row) => (
                <li
                  key={row.jenis}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="truncate text-slate-600 dark:text-slate-400">
                    {row.jenis} ({row.jumlah})
                  </span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0 dark:text-slate-100">
                    {formatRupiah(row.sisa)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>

      {/* Tabel Rincian Transaksi Sah */}
      <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-4 sm:px-5 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Daftar Pembayaran Terverifikasi
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Menampilkan {filteredPembayaran.length} transaksi sah siap cetak atau ekspor.
            </p>
          </div>

          <div className="no-print flex flex-wrap sm:inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 w-full sm:w-auto dark:bg-slate-800">
            {(
              [
                { id: 'semua', label: 'Semua Metode' },
                { id: 'Tunai', label: 'Tunai' },
                { id: 'Virtual Account BSI', label: 'VA BSI' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMetodeFilter(opt.id)}
                className={`flex-1 sm:flex-initial rounded-md px-3 py-1.5 text-center text-xs font-medium transition-colors ${
                  metodeFilter === opt.id
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {filteredPembayaran.length === 0 ? (
          <EmptyState
            icon={FileBarChart2}
            title="Belum ada transaksi untuk filter ini"
            description="Ubah filter metode pembayaran atau catat transaksi baru."
          />
        ) : (
          <>
            {/* Mobile Card View (< md) */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {filteredPembayaran.map((p) => (
                <div key={p.id} className="p-4 space-y-1.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {p.nama_santri}
                      </p>
                      <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {p.nomor_induk} · {p.kelas} · {p.nomor_kuitansi}
                      </p>
                    </div>
                    <p className="shrink-0 font-mono text-sm font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                      {formatRupiah(Number(p.nominal))}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600 dark:text-slate-400">
                    <span>
                      {p.jenis_pembayaran} ({p.metode_pembayaran})
                    </span>
                    <span className="tabular-nums">
                      {formatTanggalIndonesia(p.tanggal_bayar)}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                    <th className="px-5 py-3">Kuitansi</th>
                    <th className="px-4 py-3">Tanggal</th>
                    <th className="px-4 py-3">Santri</th>
                    <th className="px-4 py-3">Jenis</th>
                    <th className="px-4 py-3">Metode</th>
                    <th className="px-5 py-3 text-right">Nominal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredPembayaran.map((p) => (
                    <tr
                      key={p.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-5 py-3 font-mono text-xs text-slate-700 dark:text-slate-300">
                        {p.nomor_kuitansi}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500 tabular-nums whitespace-nowrap dark:text-slate-400">
                        {formatTanggalIndonesia(p.tanggal_bayar)}
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                          {p.nama_santri}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {p.nomor_induk} · {p.kelas}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-300">
                        {p.jenis_pembayaran}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                        {p.metode_pembayaran}
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-xs font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                        {formatRupiah(Number(p.nominal))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
