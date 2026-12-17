import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BellRing,
  BookOpen,
  Building2,
  CalendarDays,
  Database,
  FileText,
  History,
  Megaphone,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  ShieldCheck,
  User,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import {
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/ui/card';
import { CountUpNumber } from '../../components/ui/CountUpNumber';
import {
  DashboardIconNav,
  type DashboardIconNavItem,
} from '../../components/ui/DashboardIconNav';
import { Input } from '../../components/ui/input';
import { KpiGridSkeleton } from '../../components/ui/LoadingSkeleton';
import {
  SantriStatsChart,
  SavingsGrowthChart,
} from '../../components/ui/LuxuryCharts';
import { PondokPhoto } from '../../components/ui/PondokPhoto';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '../../components/ui/tabs';
import { PONDOK_MEDIA } from '../../constants/pondokMedia';
import { useSipondokData } from '../../context/SipondokDataContext';
import type {
  AdminDashboardStats,
  AdminRoute,
  PembayaranRow,
  SantriRow,
  TabunganTxRow,
  TunggakanRow,
} from '../../types/sipondok';
import {
  buildAdminActivityTimeline,
  buildMonthlySavingsSeries,
  buildSantriDistribution,
  formatTanggalIndonesia,
  isBsiMethod,
} from '../../utils/sipondokLogic';

interface AdminDashboardPageProps {
  onNavigate: (route: AdminRoute) => void;
}

type ActivityFilter = 'semua' | 'pembayaran' | 'tunggakan' | 'tabungan';

function getGreetingByHour(): string {
  const hour = new Date().getHours();
  if (hour >= 4 && hour < 11) return 'Selamat Pagi';
  if (hour >= 11 && hour < 15) return 'Selamat Siang';
  if (hour >= 15 && hour < 18) return 'Selamat Sore';
  return 'Selamat Malam';
}

export function AdminDashboardPage({ onNavigate }: AdminDashboardPageProps) {
  const {
    user,
    getDashboard,
    listSantri,
    listPembayaran,
    listTunggakan,
    listAllTabunganTx,
    pengumumanList,
    openSantriDetail,
  } = useSipondokData();

  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [santriList, setSantriList] = useState<SantriRow[]>([]);
  const [pembayaranList, setPembayaranList] = useState<PembayaranRow[]>([]);
  const [tunggakanList, setTunggakanList] = useState<TunggakanRow[]>([]);
  const [tabunganTxList, setTabunganTxList] = useState<TabunganTxRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('semua');
  const [activitySearch, setActivitySearch] = useState('');

  async function loadDashboard(silent = false) {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setErrorMsg('');
    try {
      const [dashRes, santriRows, bayarRows, tagihanRows, tabTxRows] =
        await Promise.all([
          getDashboard(),
          listSantri('', ''),
          listPembayaran(''),
          listTunggakan(''),
          listAllTabunganTx(300).catch(() => [] as TabunganTxRow[]),
        ]);
      setStats(dashRes.stats);
      setSantriList(santriRows);
      setPembayaranList(bayarRows);
      setTunggakanList(tagihanRows);
      setTabunganTxList(tabTxRows);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal memuat ringkasan dari Supabase.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    void loadDashboard();
  }, []);

  const savingsGrowthData = useMemo(
    () =>
      buildMonthlySavingsSeries(
        tabunganTxList,
        stats?.total_saldo_tabungan ?? 0,
        6
      ),
    [tabunganTxList, stats?.total_saldo_tabungan]
  );

  const santriDistribution = useMemo(
    () => buildSantriDistribution(santriList),
    [santriList]
  );

  const activityTimeline = useMemo(
    () =>
      buildAdminActivityTimeline({
        pembayaran: pembayaranList,
        tunggakan: tunggakanList,
        tabungan: tabunganTxList,
        pengumuman: pengumumanList,
      }),
    [pembayaranList, tunggakanList, tabunganTxList, pengumumanList]
  );

  const filteredActivities = useMemo(() => {
    const q = activitySearch.trim().toLowerCase();
    return activityTimeline.filter((entry) => {
      if (activityFilter !== 'semua' && entry.kind !== activityFilter) {
        return false;
      }
      if (!q) return true;
      return (
        entry.title.toLowerCase().includes(q) ||
        entry.subtitle.toLowerCase().includes(q) ||
        (entry.amountLabel ?? '').toLowerCase().includes(q)
      );
    });
  }, [activityTimeline, activityFilter, activitySearch]);

  const paymentChannels = useMemo(() => {
    let tunai = 0;
    let bsi = 0;
    let pending = 0;
    for (const p of pembayaranList) {
      if (p.status_verifikasi === 'menunggu_verifikasi') {
        pending += 1;
        continue;
      }
      if (p.status_verifikasi !== 'sah') continue;
      if (isBsiMethod(p.metode_pembayaran)) {
        bsi += 1;
      } else {
        tunai += 1;
      }
    }
    return { tunai, bsi, pending };
  }, [pembayaranList]);

  const firstName = user?.nama_lengkap ?? 'Admin';
  const latestAnnouncement = pengumumanList[0] ?? null;

  const adminIconMenus = useMemo<DashboardIconNavItem[]>(
    () => [
      {
        id: 'santri',
        label: 'Data Santri',
        icon: Users,
        onClick: () => onNavigate('santri'),
      },
      {
        id: 'wali-list',
        label: 'Wali Santri',
        icon: UserCheck,
        onClick: () => onNavigate('wali-list'),
      },
      {
        id: 'pengumuman',
        label: 'Pengumuman',
        icon: Megaphone,
        onClick: () => onNavigate('pengumuman'),
      },
      {
        id: 'pembayaran',
        label: 'Pembayaran',
        icon: ReceiptText,
        tone: 'gold',
        onClick: () => onNavigate('pembayaran'),
      },
      {
        id: 'tunggakan',
        label: 'Tunggakan',
        icon: BellRing,
        tone: 'gold',
        onClick: () => onNavigate('tunggakan'),
      },
      {
        id: 'tabungan',
        label: 'Tabungan',
        icon: Wallet,
        tone: 'gold',
        onClick: () => onNavigate('tabungan'),
      },
      {
        id: 'laporan',
        label: 'Laporan',
        icon: BarChart3,
        tone: 'gold',
        onClick: () => onNavigate('laporan'),
      },
      {
        id: 'riwayat',
        label: 'Riwayat Transaksi',
        icon: History,
        onClick: () => onNavigate('riwayat'),
      },
      {
        id: 'pengguna',
        label: 'Manajemen Pengguna',
        icon: ShieldCheck,
        onClick: () => onNavigate('pengguna'),
      },
      {
        id: 'profil',
        label: 'Profil Saya',
        icon: User,
        onClick: () => onNavigate('profil'),
      },
      {
        id: 'pengaturan-supabase',
        label: 'Status Supabase',
        icon: Database,
        onClick: () => onNavigate('pengaturan-supabase'),
      },
      {
        id: 'panduan-supabase',
        label: 'Panduan Supabase',
        icon: BookOpen,
        onClick: () => onNavigate('panduan-supabase'),
      },
    ],
    [onNavigate]
  );

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="luxury-card h-24 p-5">
          <div className="luxury-skeleton h-full w-full rounded-lg" />
        </div>
        <KpiGridSkeleton count={4} />
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="luxury-card h-72 p-5 xl:col-span-7">
            <div className="luxury-skeleton h-full w-full rounded-lg" />
          </div>
          <div className="luxury-card h-72 p-5 xl:col-span-5">
            <div className="luxury-skeleton h-full w-full rounded-lg" />
          </div>
        </div>
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div
        role="alert"
        className="luxury-card mx-auto flex max-w-5xl items-start justify-between gap-4 rounded-2xl border-[#762F3B]/40 bg-[#762F3B]/8 p-5 text-sm text-[#762F3B] dark:text-[#E89AA6]"
      >
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-bold">Gagal Memuat Data Database</p>
            <p className="mt-1 text-xs opacity-90">{errorMsg}</p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void loadDashboard()}
        >
          Coba Lagi
        </Button>
      </div>
    );
  }

  const todayFormatted = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  const activePercent =
    (stats?.total_santri ?? 0) > 0
      ? Math.round(((stats?.total_aktif ?? 0) / (stats?.total_santri ?? 1)) * 100)
      : 0;

  return (
    <div className="mx-auto max-w-7xl min-w-0 space-y-6">
      {/* 1. EXECUTIVE ACTION HEADER BAR */}
      <section
        aria-label="Ringkasan pimpinan tata usaha"
        className="luxury-card flex flex-col justify-between gap-4 rounded-2xl px-5 py-4 sm:px-6 md:flex-row md:items-center"
      >
        <div className="min-w-0 space-y-1">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#8C6D32] dark:text-[#C6A66B]">
            Pondok Pesantren Ulumul Qur&apos;an Putra · Panel Tata Usaha
          </p>
          <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-[26px]">
            {getGreetingByHour()}, {firstName}
          </h2>
          <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="h-3.5 w-3.5 text-[#C6A66B]" />
              {todayFormatted}
            </span>
            <span aria-hidden="true">·</span>
            <span>Ringkasan Keuangan, Tabungan &amp; Layanan Wali</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={refreshing}
            onClick={() => void loadDashboard(true)}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
            />
            <span>{refreshing ? 'Menyegarkan...' : 'Muat Ulang'}</span>
          </Button>

          <Button size="sm" onClick={() => onNavigate('pembayaran')}>
            <Plus className="h-3.5 w-3.5" />
            <span>Catat Pembayaran</span>
          </Button>
        </div>
      </section>

      {/* MENU UTAMA ADMIN BERBENTUK IKON */}
      <DashboardIconNav
        eyebrow="Menu Utama Administrasi"
        title="Navigasi Cepat Modul SIPONDOK"
        description="Pilih ikon modul untuk langsung membuka halaman administrasi"
        items={adminIconMenus}
        columnsClassName="grid-cols-4 sm:grid-cols-6"
        ariaLabel="Navigasi menu utama admin"
      />

      {/* 2. ROW 1: MATRIKS IKHTISAR LEMBAGA (Floating Glass Stat Cards) */}
      <section
        aria-label="Matriks ringkasan aset pondok"
        className="bento-ledger"
      >
        <div className="bento-cell col-span-12 flex flex-col">
          <CardHeader className="border-b border-border/70">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8C6D32] dark:text-[#C6A66B]">
                Ikhtisar Lembaga
              </p>
              <CardTitle className="mt-0.5">Matriks Pondok</CardTitle>
              <CardDescription className="mt-0.5">
                Klik kartu ringkasan untuk membuka modul administrasi terkait
              </CardDescription>
            </div>
          </CardHeader>

          <div className="grid flex-1 grid-cols-1 gap-3.5 p-5 sm:grid-cols-2 lg:grid-cols-4">
            {/* Kuadran 1: Santri */}
            <button
              type="button"
              onClick={() => onNavigate('santri')}
              className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-[#C6A66B]/30 bg-gradient-to-br from-[#123D32] via-[#194B3C] to-[#0B261F] p-5 text-left text-white shadow-md transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg cursor-pointer"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#C6A66B]">
                  Jumlah Santri
                </span>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#C6A66B]/35 bg-[#0B261F]/50 text-[#C6A66B]">
                  <Users className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-4">
                <p className="text-3xl font-bold tracking-tight tabular-nums">
                  <CountUpNumber value={stats?.total_santri ?? 0} />
                </p>
                <div className="mt-2 flex items-center justify-between text-[11px] text-white/85">
                  <span className="tabular-nums">
                    {stats?.total_aktif ?? 0} aktif ({activePercent}%)
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-[#C6A66B] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </div>
              </div>
            </button>

            {/* Kuadran 2: Total Pembayaran */}
            <button
              type="button"
              onClick={() => onNavigate('pembayaran')}
              className="luxury-card-interactive group flex flex-col justify-between rounded-2xl p-5 text-left cursor-pointer"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-primary">
                  Total Pembayaran
                </span>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#194B3C]/20 bg-[#194B3C]/10 text-[#123D32] dark:border-[#C6A66B]/25 dark:bg-[#194B3C]/50 dark:text-[#C6A66B]">
                  <ReceiptText className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-4">
                <p className="truncate text-xl font-bold tracking-tight text-foreground tabular-nums">
                  <CountUpNumber
                    value={stats?.total_pembayaran_sah ?? 0}
                    format="rupiah"
                  />
                </p>
                <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
                  <span className="tabular-nums">
                    {stats?.total_transaksi_pembayaran ?? 0} transaksi sah
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-[#123D32] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 dark:text-[#C6A66B]" />
                </div>
              </div>
            </button>

            {/* Kuadran 3: Total Tunggakan */}
            <button
              type="button"
              onClick={() => onNavigate('tunggakan')}
              className="luxury-card-interactive group flex flex-col justify-between rounded-2xl p-5 text-left cursor-pointer"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#762F3B] dark:text-[#E89AA6]">
                  Total Tunggakan
                </span>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#762F3B]/25 bg-[#762F3B]/10 text-[#762F3B] dark:border-[#E89AA6]/25 dark:bg-[#762F3B]/30 dark:text-[#E89AA6]">
                  <BellRing className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-4">
                <p className="truncate text-xl font-bold tracking-tight text-[#762F3B] tabular-nums dark:text-[#E89AA6]">
                  <CountUpNumber
                    value={stats?.total_sisa_tunggakan ?? 0}
                    format="rupiah"
                  />
                </p>
                <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
                  <span className="tabular-nums">
                    {stats?.jumlah_tunggakan_aktif ?? 0} aktif ·{' '}
                    {stats?.jumlah_lewat_batas ?? 0} lewat batas
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-[#762F3B] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 dark:text-[#E89AA6]" />
                </div>
              </div>
            </button>

            {/* Kuadran 4: Total Tabungan */}
            <button
              type="button"
              onClick={() => onNavigate('tabungan')}
              className="luxury-card-interactive group flex flex-col justify-between rounded-2xl p-5 text-left cursor-pointer"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#8C6D32] dark:text-[#C6A66B]">
                  Total Tabungan
                </span>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#C6A66B]/30 bg-[#C6A66B]/15 text-[#8C6D32] dark:text-[#C6A66B]">
                  <Wallet className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-4">
                <p className="truncate text-xl font-bold tracking-tight text-foreground tabular-nums">
                  <CountUpNumber
                    value={stats?.total_saldo_tabungan ?? 0}
                    format="rupiah"
                  />
                </p>
                <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
                  <span className="tabular-nums">
                    {tabunganTxList.length} mutasi uang saku
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-[#8C6D32] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 dark:text-[#C6A66B]" />
                </div>
              </div>
            </button>
          </div>
        </div>
      </section>

      {/* 3. ROW 2: 3 ACTION FOCUS CELLS */}
      <section
        aria-label="Fokus operasional keuangan harian"
        className="bento-ledger"
      >
        {/* Cell A: Pembayaran & Verifikasi */}
        <div className="bento-cell col-span-12 flex flex-col justify-between p-5 md:col-span-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#123D32] dark:text-[#C6A66B]">
                Penerimaan Kas &amp; Bank
              </span>
              <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#194B3C]/20 bg-[#194B3C]/10 text-[#123D32] dark:text-[#C6A66B]">
                <ReceiptText className="h-3.5 w-3.5" />
              </span>
            </div>
            <h3 className="mt-1.5 text-base font-bold text-foreground">
              Pembayaran &amp; Verifikasi
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Proporsi pembayaran sah Tunai satu pintu vs Transfer / VA Bank BSI.
            </p>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3.5">
            <div className="flex flex-wrap items-center gap-1.5 text-xs tabular-nums">
              <span className="font-bold text-foreground">
                {paymentChannels.tunai} Tunai
              </span>
              <span className="text-muted-foreground">·</span>
              <span className="font-bold text-primary">
                {paymentChannels.bsi} Bank BSI
              </span>
              {paymentChannels.pending > 0 && (
                <Badge variant="gold">
                  {paymentChannels.pending} Menunggu
                </Badge>
              )}
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onNavigate('pembayaran')}
            >
              {paymentChannels.pending > 0 ? 'Verifikasi' : 'Catat'}
            </Button>
          </div>
        </div>

        {/* Cell B: Pengingat Jatuh Tempo */}
        <div className="bento-cell col-span-12 flex flex-col justify-between p-5 md:col-span-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#762F3B] dark:text-[#E89AA6]">
                Penagihan &amp; WhatsApp
              </span>
              <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#762F3B]/20 bg-[#762F3B]/10 text-[#762F3B] dark:text-[#E89AA6]">
                <BellRing className="h-3.5 w-3.5" />
              </span>
            </div>
            <h3 className="mt-1.5 text-base font-bold text-foreground">
              Pengingat Jatuh Tempo
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Tagihan melewati tenggat waktu yang perlu ditindaklanjuti ke wali.
            </p>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-border/70 pt-3.5">
            <div className="flex items-center gap-2 text-xs tabular-nums">
              <Badge
                variant={
                  (stats?.jumlah_lewat_batas ?? 0) > 0
                    ? 'destructive'
                    : 'emerald'
                }
              >
                {stats?.jumlah_lewat_batas ?? 0} Lewat Batas
              </Badge>
              <span className="text-muted-foreground">
                / {stats?.jumlah_tunggakan_aktif ?? 0} aktif
              </span>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onNavigate('tunggakan')}
            >
              Kelola
            </Button>
          </div>
        </div>

        {/* Cell C: Rekap & Ekspor Laporan */}
        <div className="bento-cell col-span-12 flex flex-col justify-between p-5 md:col-span-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8C6D32] dark:text-[#C6A66B]">
                Pelaporan &amp; Audit
              </span>
              <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#C6A66B]/25 bg-[#C6A66B]/12 text-[#8C6D32] dark:text-[#C6A66B]">
                <BarChart3 className="h-3.5 w-3.5" />
              </span>
            </div>
            <h3 className="mt-1.5 text-base font-bold text-foreground">
              Rekap &amp; Ekspor Laporan
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Cetak buku rekap administrasi, laporan periodik, dan ekspor CSV.
            </p>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-border/70 pt-3.5">
            <span className="text-xs font-bold text-foreground tabular-nums">
              {(stats?.total_transaksi_pembayaran ?? 0) + tabunganTxList.length}{' '}
              total entri tercatat
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onNavigate('laporan')}
            >
              Buka Laporan
            </Button>
          </div>
        </div>
      </section>

      {/* 4. ROW 3: SAVINGS AREA CHART (5 COLS) + INTERACTIVE ACTIVITY LEDGER TABLE (7 COLS) */}
      <section
        aria-label="Tabungan santri dan buku transaksi terbaru"
        className="bento-ledger"
      >
        <div className="bento-cell col-span-12 xl:col-span-5">
          <SavingsGrowthChart
            data={savingsGrowthData}
            totalSaldo={stats?.total_saldo_tabungan ?? 0}
            embedded
          />
        </div>

        {/* Interactive Filterable Recent Financial Ledger Table */}
        <div className="bento-cell col-span-12 flex flex-col xl:col-span-7">
          <CardHeader className="flex-wrap border-b border-border/70">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8C6D32] dark:text-[#C6A66B]">
                Linimasa Terpadu
              </p>
              <CardTitle className="mt-0.5">
                Buku Transaksi &amp; Aktivitas Terbaru
              </CardTitle>
              <CardDescription className="mt-0.5">
                Klik baris santri untuk membuka rincian profil keuangan lengkap
              </CardDescription>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => onNavigate('riwayat')}
            >
              <span>Semua Riwayat</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </CardHeader>

          {/* Toolbar: Filter Tabs + Search Input */}
          <div className="flex flex-col justify-between gap-3 border-b border-border/70 bg-[#F2ECE0]/70 px-5 py-3 dark:bg-[#0B261F]/60 sm:flex-row sm:items-center">
            <Tabs
              value={activityFilter}
              onValueChange={(v) => setActivityFilter(v as ActivityFilter)}
            >
              <TabsList>
                <TabsTrigger value="semua">Semua</TabsTrigger>
                <TabsTrigger value="pembayaran">Pembayaran</TabsTrigger>
                <TabsTrigger value="tunggakan">Tunggakan</TabsTrigger>
                <TabsTrigger value="tabungan">Tabungan</TabsTrigger>
              </TabsList>
            </Tabs>

            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="text"
                value={activitySearch}
                onChange={(e) => setActivitySearch(e.target.value)}
                placeholder="Cari aktivitas atau santri..."
                className="h-8 pl-8 text-xs"
              />
            </div>
          </div>

          <div className="flex-1">
            {filteredActivities.length === 0 ? (
              <p className="px-5 py-12 text-center text-xs text-muted-foreground">
                Tidak ada catatan aktivitas yang sesuai filter saat ini.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Kategori</TableHead>
                    <TableHead>Keterangan &amp; Santri</TableHead>
                    <TableHead>Tanggal</TableHead>
                    <TableHead className="text-right">Nominal</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredActivities.slice(0, 7).map((entry) => {
                    const badgeVariant =
                      entry.kind === 'pembayaran'
                        ? 'emerald'
                        : entry.kind === 'tunggakan'
                          ? 'destructive'
                          : entry.kind === 'tabungan'
                            ? 'gold'
                            : 'secondary';

                    const badgeLabel =
                      entry.kind === 'pembayaran'
                        ? 'Pembayaran'
                        : entry.kind === 'tunggakan'
                          ? 'Tunggakan'
                          : entry.kind === 'tabungan'
                            ? 'Tabungan'
                            : 'Pengumuman';

                    return (
                      <TableRow
                        key={entry.id}
                        onClick={() => {
                          if (entry.santriId) {
                            openSantriDetail(entry.santriId);
                          } else {
                            onNavigate(entry.route);
                          }
                        }}
                        className="cursor-pointer"
                      >
                        <TableCell>
                          <Badge variant={badgeVariant}>{badgeLabel}</Badge>
                        </TableCell>
                        <TableCell className="max-w-[260px]">
                          <p className="truncate font-bold text-foreground">
                            {entry.title}
                          </p>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {entry.subtitle}
                          </p>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-[11px] text-muted-foreground tabular-nums">
                          {formatTanggalIndonesia(entry.dateIso)}
                        </TableCell>
                        <TableCell className="text-right font-bold tabular-nums">
                          {entry.amountLabel ? (
                            <span
                              className={
                                entry.kind === 'tunggakan'
                                  ? 'text-[#762F3B] dark:text-[#E89AA6]'
                                  : 'text-primary'
                              }
                            >
                              {entry.amountLabel}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </div>
        </div>
      </section>

      {/* 5. ROW 4: SANTRI STATS DONUT (5 COLS) + PROFIL & KABAR PONDOK SHOWCASE (7 COLS) */}
      <section
        aria-label="Demografi santri dan identitas lembaga"
        className="bento-ledger"
      >
        <div className="bento-cell col-span-12 xl:col-span-5">
          <SantriStatsChart
            summary={santriDistribution}
            onSelectSantri={() => onNavigate('santri')}
            embedded
          />
        </div>

        <div className="bento-cell col-span-12 flex flex-col xl:col-span-7">
          <CardHeader className="flex-wrap border-b border-border/70">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8C6D32] dark:text-[#C6A66B]">
                Identitas &amp; Informasi Resmi
              </p>
              <CardTitle className="mt-0.5">
                Pondok Pesantren Ulumul Qur&apos;an Putra
              </CardTitle>
              <CardDescription className="mt-0.5">
                Akses cepat direktori pondok, pengumuman wali, dan tata kelola
                sistem
              </CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onNavigate('tentang-pondok')}
            >
              <Building2 className="h-3.5 w-3.5" />
              <span>Tentang Pondok</span>
            </Button>
          </CardHeader>

          <CardContent className="grid flex-1 grid-cols-1 gap-5 md:grid-cols-12 md:items-stretch">
            {/* Unobstructed Stage Photo Showcase */}
            <div className="overflow-hidden rounded-2xl border border-[#E5DCCB] bg-[#F2ECE0] p-1 shadow-xs dark:border-[#C6A66B]/20 dark:bg-[#0B261F] md:col-span-6">
              <PondokPhoto
                src={PONDOK_MEDIA.adminHero.src}
                alt={PONDOK_MEDIA.adminHero.alt}
                className="h-full min-h-[200px] w-full rounded-xl"
                imgClassName="h-full w-full rounded-xl object-cover object-[center_42%]"
              />
            </div>

            {/* Latest Announcement + Institutional Directory Links */}
            <div className="flex flex-col justify-between gap-4 md:col-span-6">
              <div className="institutional-inset rounded-2xl p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#8C6D32] dark:text-[#C6A66B]">
                    <Megaphone className="h-3.5 w-3.5" />
                    Pengumuman Terkini
                  </span>
                  {latestAnnouncement && (
                    <span className="text-[11px] text-muted-foreground tabular-nums">
                      {formatTanggalIndonesia(latestAnnouncement.tanggal)}
                    </span>
                  )}
                </div>

                {latestAnnouncement ? (
                  <>
                    <p className="mt-2 font-bold text-foreground">
                      {latestAnnouncement.judul}
                    </p>
                    <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-muted-foreground">
                      {latestAnnouncement.isi}
                    </p>
                  </>
                ) : (
                  <p className="mt-2 text-xs text-muted-foreground">
                    Belum ada pengumuman pondok yang dipublikasikan.
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => onNavigate('pengumuman')}
                  className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
                >
                  <span>Kelola Pengumuman</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onNavigate('wali-list')}
                  className="justify-start"
                >
                  <UserCheck className="h-3.5 w-3.5 text-primary" />
                  <span>Wali Santri</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onNavigate('pengguna')}
                  className="justify-start"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                  <span>Pengguna</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onNavigate('pengaturan-supabase')}
                  className="justify-start"
                >
                  <FileText className="h-3.5 w-3.5 text-[#8C6D32] dark:text-[#C6A66B]" />
                  <span>Status DB</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onNavigate('rencana-apsi')}
                  className="justify-start"
                >
                  <FileText className="h-3.5 w-3.5 text-[#8C6D32] dark:text-[#C6A66B]" />
                  <span>Rencana APSI</span>
                </Button>
              </div>
            </div>
          </CardContent>
        </div>
      </section>
    </div>
  );
}
