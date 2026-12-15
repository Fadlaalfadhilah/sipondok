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
import { Button } from '../../components/ui/button';
import { CountUpNumber } from '../../components/ui/CountUpNumber';
import { EmptyState } from '../../components/ui/EmptyState';
import { KpiGridSkeleton } from '../../components/ui/LoadingSkeleton';
import { PaymentArrearsChart } from '../../components/ui/PaymentArrearsChart';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '../../components/ui/tabs';
import { useToast } from '../../components/ui/ToastProvider';
import { useSipondokData } from '../../context/SipondokDataContext';
import type {
  AdminDashboardStats,
  MetodePembayaran,
  PembayaranRow,
  TunggakanRow,
} from '../../types/sipondok';
import {
  buildMonthlyPaymentArrearsSeries,
  formatRupiah,
  formatTanggalIndonesia,
  isBsiMethod,
} from '../../utils/sipondokLogic';

export function LaporanPage() {
  const { getDashboard, listPembayaran, listTunggakan } = useSipondokData();
  const { showToast } = useToast();

  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [pembayaranList, setPembayaranList] = useState<PembayaranRow[]>([]);
  const [tunggakanList, setTunggakanList] = useState<TunggakanRow[]>([]);
  const [metodeFilter, setMetodeFilter] = useState<'semua' | MetodePembayaran>(
    'semua'
  );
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
    const bsi = sah.filter((p) => isBsiMethod(p.metode_pembayaran));
    return {
      tunaiCount: tunai.length,
      tunaiTotal: tunai.reduce((acc, p) => acc + Number(p.nominal), 0),
      vaCount: bsi.length,
      vaTotal: bsi.reduce((acc, p) => acc + Number(p.nominal), 0),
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
      <div className="mx-auto max-w-7xl space-y-6">
        <KpiGridSkeleton count={4} />
        <div className="luxury-card h-64 rounded-2xl p-5">
          <div className="luxury-skeleton h-full w-full rounded-xl" />
        </div>
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div
        role="alert"
        className="mx-auto max-w-5xl flex items-start justify-between gap-4 rounded-2xl border border-[#762F3B]/45 bg-[#FFFDF8] p-5 text-sm text-[#762F3B] dark:bg-[#2A1418] dark:text-[#E89AA6]"
      >
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-bold">Gagal Memuat Laporan</p>
            <p className="mt-1 text-xs opacity-90">{errorMsg}</p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void loadReport()}
        >
          Coba Lagi
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl min-w-0 space-y-6">
      {/* Action Header */}
      <div className="luxury-card flex flex-col gap-3 rounded-2xl p-5 sm:p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#C6A66B]">
            Ikhtisar Keuangan Pondok
          </p>
          <h2 className="mt-0.5 text-lg font-bold text-[#123D32] dark:text-[#FFFDF8]">
            Rekapitulasi Keuangan &amp; Administrasi Pondok
          </h2>
          <p className="mt-0.5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
            Ringkasan pembayaran tunai, Transfer / VA BSI, posisi tunggakan, dan saldo tabungan santri.
          </p>
        </div>
        <div className="no-print flex flex-wrap items-center gap-2 w-full sm:w-auto shrink-0">
          <Button
            type="button"
            variant="outline"
            onClick={handleExportCsv}
            disabled={filteredPembayaran.length === 0}
            className="flex-1 sm:flex-initial"
          >
            <Download className="h-3.5 w-3.5 text-[#C6A66B]" />
            <span>Unduh CSV</span>
          </Button>
          <Button
            type="button"
            onClick={() => window.print()}
            className="flex-1 sm:flex-initial"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Cetak Laporan</span>
          </Button>
        </div>
      </div>

      {/* 4 Metrik Rekap (Lyra Hairline Bento) */}
      <div className="bento-ledger">
        <div className="bento-cell col-span-12 bg-[#123D32] p-5 text-[#FFFDF8] sm:col-span-6 xl:col-span-3">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.12em] text-[#C6A66B]">
            <span>Total Santri Aktif</span>
            <Users className="h-4 w-4 shrink-0" />
          </div>
          <p className="mt-2.5 text-2xl font-bold text-[#FFFDF8] tabular-nums">
            <CountUpNumber value={stats?.total_aktif ?? 0} />{' '}
            <span className="text-xs font-normal text-[#E5DCCB]">
              / {stats?.total_santri ?? 0}
            </span>
          </p>
        </div>

        <div className="bento-cell col-span-12 p-5 sm:col-span-6 xl:col-span-3">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.12em] text-primary">
            <span>Realisasi Pembayaran Sah</span>
            <ReceiptText className="h-4 w-4 shrink-0" />
          </div>
          <p className="mt-2.5 truncate text-xl font-bold text-foreground tabular-nums sm:text-2xl">
            <CountUpNumber
              value={stats?.total_pembayaran_sah ?? 0}
              format="rupiah"
            />
          </p>
        </div>

        <div className="bento-cell col-span-12 p-5 sm:col-span-6 xl:col-span-3">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.12em] text-[#762F3B] dark:text-[#E89AA6]">
            <span>Sisa Tunggakan Aktif</span>
            <FileBarChart2 className="h-4 w-4 shrink-0" />
          </div>
          <p className="mt-2.5 truncate text-xl font-bold text-[#762F3B] tabular-nums sm:text-2xl dark:text-[#FFFDF8]">
            <CountUpNumber
              value={stats?.total_sisa_tunggakan ?? 0}
              format="rupiah"
            />
          </p>
        </div>

        <div className="bento-cell col-span-12 bg-background p-5 sm:col-span-6 xl:col-span-3">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.12em] text-[#8C6D32] dark:text-[#C6A66B]">
            <span>Total Saldo Tabungan</span>
            <Wallet className="h-4 w-4 shrink-0" />
          </div>
          <p className="mt-2.5 truncate text-xl font-bold text-primary tabular-nums sm:text-2xl">
            <CountUpNumber
              value={stats?.total_saldo_tabungan ?? 0}
              format="rupiah"
            />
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

        <section className="luxury-card xl:col-span-4 min-w-0 overflow-hidden rounded-2xl p-5 sm:p-6 space-y-5">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#C6A66B]">
              Kanal Transaksi
            </p>
            <h3 className="mt-0.5 text-base font-bold text-[#123D32] dark:text-[#FFFDF8]">
              Penerimaan per Metode
            </h3>
            <p className="mt-0.5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
              Distribusi pembayaran sah tunai kantor dan Transfer / VA BSI.
            </p>
          </div>

          <div className="space-y-3">
            <div className="luxury-surface-soft rounded-xl p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#252822] dark:text-[#FFFDF8]">
                  Pembayaran Tunai
                </span>
                <span className="text-[#5A5C52] tabular-nums dark:text-[#C9C2B0]">
                  {rekapMetode.tunaiCount} trx
                </span>
              </div>
              <p className="mt-1 text-lg font-bold text-[#123D32] tabular-nums dark:text-[#C6A66B]">
                {formatRupiah(rekapMetode.tunaiTotal)}
              </p>
            </div>

            <div className="luxury-surface-soft rounded-xl p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#252822] dark:text-[#FFFDF8]">
                  Transfer &amp; VA BSI
                </span>
                <span className="text-[#5A5C52] tabular-nums dark:text-[#C9C2B0]">
                  {rekapMetode.vaCount} trx
                </span>
              </div>
              <p className="mt-1 text-lg font-bold text-[#123D32] tabular-nums dark:text-[#FFFDF8]">
                {formatRupiah(rekapMetode.vaTotal)}
              </p>
            </div>
          </div>

          <div className="border-t border-[#E5DCCB] pt-4 dark:border-[#C6A66B]/20">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#123D32] dark:text-[#C6A66B]">
              Posisi Tagihan per Jenis
            </h4>
            <ul className="mt-2.5 space-y-2 text-xs">
              {rekapJenisTagihan.map((row) => (
                <li
                  key={row.jenis}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="truncate text-[#5A5C52] dark:text-[#C9C2B0]">
                    {row.jenis} ({row.jumlah})
                  </span>
                  <span className="font-bold text-[#252822] tabular-nums shrink-0 dark:text-[#FFFDF8]">
                    {formatRupiah(row.sisa)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>

      {/* Tabel Rincian Transaksi Sah */}
      <section className="luxury-card min-w-0 overflow-hidden rounded-2xl">
        <div className="flex flex-col gap-3 border-b border-[#E5DCCB] px-4 sm:px-6 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-[#C6A66B]/20">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#C6A66B]">
              Pembukuan Resmi
            </p>
            <h3 className="mt-0.5 text-base font-bold text-[#123D32] dark:text-[#FFFDF8]">
              Daftar Pembayaran Terverifikasi
            </h3>
            <p className="mt-0.5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
              Menampilkan {filteredPembayaran.length} transaksi sah siap cetak atau ekspor.
            </p>
          </div>

          <Tabs
            value={metodeFilter}
            onValueChange={(v) =>
              setMetodeFilter(v as 'semua' | MetodePembayaran)
            }
            className="no-print"
          >
            <TabsList>
              <TabsTrigger value="semua">Semua Metode</TabsTrigger>
              <TabsTrigger value="Tunai">Tunai</TabsTrigger>
              <TabsTrigger value="Transfer BSI">Transfer BSI</TabsTrigger>
              <TabsTrigger value="Virtual Account BSI">VA BSI</TabsTrigger>
            </TabsList>
          </Tabs>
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
            <div className="divide-y divide-border md:hidden">
              {filteredPembayaran.map((p) => (
                <div key={p.id} className="space-y-1.5 p-4 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-foreground">
                        {p.nama_santri}
                      </p>
                      <p className="text-[11px] text-muted-foreground tabular-nums">
                        {p.nomor_induk} · {p.kelas} · {p.nomor_kuitansi}
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-bold text-primary tabular-nums">
                      {formatRupiah(Number(p.nominal))}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-muted-foreground">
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

            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Kuitansi</TableHead>
                    <TableHead>Tanggal</TableHead>
                    <TableHead>Santri</TableHead>
                    <TableHead>Jenis</TableHead>
                    <TableHead>Metode</TableHead>
                    <TableHead className="text-right">Nominal</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredPembayaran.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="font-bold text-primary tabular-nums">
                        {p.nomor_kuitansi}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-muted-foreground tabular-nums">
                        {formatTanggalIndonesia(p.tanggal_bayar)}
                      </TableCell>
                      <TableCell>
                        <p className="font-bold text-foreground">
                          {p.nama_santri}
                        </p>
                        <p className="text-[11px] text-muted-foreground tabular-nums">
                          {p.nomor_induk} · {p.kelas}
                        </p>
                      </TableCell>
                      <TableCell className="text-foreground">
                        {p.jenis_pembayaran}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {p.metode_pembayaran}
                      </TableCell>
                      <TableCell className="text-right font-bold text-primary tabular-nums">
                        {formatRupiah(Number(p.nominal))}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
