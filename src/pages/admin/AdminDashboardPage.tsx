import { useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  BellRing,
  BookOpen,
  History,
  Megaphone,
  ReceiptText,
  Settings,
  ShieldCheck,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import {
  DashboardIconGrid,
  type DashboardMenuTile,
} from '../../components/ui/DashboardIconGrid';
import { KpiGridSkeleton } from '../../components/ui/LoadingSkeleton';
import { PondokPhoto } from '../../components/ui/PondokPhoto';
import { SipondokLogo } from '../../components/ui/SipondokLogo';
import { PONDOK_MEDIA } from '../../constants/pondokMedia';
import { useSipondokData } from '../../context/SipondokDataContext';
import type { AdminDashboardStats, AdminRoute } from '../../types/sipondok';
import { formatRupiah } from '../../utils/sipondokLogic';

interface AdminDashboardPageProps {
  onNavigate: (route: AdminRoute) => void;
}

export function AdminDashboardPage({ onNavigate }: AdminDashboardPageProps) {
  const { user, getDashboard } = useSipondokData();

  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  async function loadDashboard() {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await getDashboard();
      setStats(res.stats);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal memuat ringkasan dari Supabase.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadDashboard();
  }, []);

  const firstName = user?.nama_lengkap ?? 'Admin';

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        <KpiGridSkeleton count={3} />
        <div className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div
        role="alert"
        className="mx-auto max-w-5xl flex items-start justify-between gap-4 rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-900 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200"
      >
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-700 dark:text-rose-400" />
          <div>
            <p className="font-semibold">Gagal Memuat Data Database</p>
            <p className="mt-1 text-xs text-rose-800 dark:text-rose-300">
              {errorMsg}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadDashboard()}
          className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-900 hover:bg-rose-100 dark:border-rose-700 dark:bg-slate-900 dark:text-rose-200"
        >
          Coba Lagi
        </button>
      </div>
    );
  }

  const todayFormatted = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  const adminMenuTiles: DashboardMenuTile[] = [
    {
      id: 'santri',
      label: 'Data Santri',
      tooltipTitle: 'Data Santri',
      tooltipDescription: 'Kelola profil, NIS, kelas, dan status aktif santri',
      icon: Users,
      tone: 'emerald',
      onClick: () => onNavigate('santri'),
    },
    {
      id: 'wali-list',
      label: 'Data Wali Santri',
      tooltipTitle: 'Data Wali Santri',
      tooltipDescription: 'Pantau kontak WhatsApp wali dan tautan akun santri',
      icon: UserCheck,
      tone: 'emerald',
      onClick: () => onNavigate('wali-list'),
    },
    {
      id: 'tunggakan',
      label: 'Tunggakan',
      tooltipTitle: 'Tunggakan & Pengingat',
      tooltipDescription: 'Kelola tagihan belum lunas dan kirim pengingat WA',
      icon: BellRing,
      tone: 'crimson',
      onClick: () => onNavigate('tunggakan'),
    },
    {
      id: 'pembayaran',
      label: 'Pembayaran',
      tooltipTitle: 'Pembayaran & Kuitansi',
      tooltipDescription: 'Catat pembayaran tunai dan pantau Virtual Account BSI',
      icon: ReceiptText,
      tone: 'emerald',
      onClick: () => onNavigate('pembayaran'),
    },
    {
      id: 'tabungan',
      label: 'Tabungan',
      tooltipTitle: 'Tabungan Santri',
      tooltipDescription: 'Catat setoran, penarikan, dan saldo uang saku santri',
      icon: Wallet,
      tone: 'emerald',
      onClick: () => onNavigate('tabungan'),
    },
    {
      id: 'laporan',
      label: 'Laporan',
      tooltipTitle: 'Laporan Administrasi',
      tooltipDescription: 'Grafik pembayaran, rekap tunggakan, cetak, dan ekspor CSV',
      icon: BarChart3,
      tone: 'emerald',
      onClick: () => onNavigate('laporan'),
    },
    {
      id: 'riwayat',
      label: 'Riwayat Transaksi',
      tooltipTitle: 'Riwayat Transaksi',
      tooltipDescription: 'Telusuri aktivitas pembayaran, mutasi tabungan, dan log WA',
      icon: History,
      tone: 'emerald',
      onClick: () => onNavigate('riwayat'),
    },
    {
      id: 'pengumuman',
      label: 'Pengumuman',
      tooltipTitle: 'Pengumuman Pesantren',
      tooltipDescription: 'Buat dan kelola informasi resmi untuk portal wali santri',
      icon: Megaphone,
      tone: 'crimson',
      onClick: () => onNavigate('pengumuman'),
    },
    {
      id: 'pengguna',
      label: 'Manajemen Pengguna',
      tooltipTitle: 'Manajemen Pengguna',
      tooltipDescription: 'Kelola daftar akun staf admin dan akun wali santri',
      icon: ShieldCheck,
      tone: 'emerald',
      onClick: () => onNavigate('pengguna'),
    },
    {
      id: 'pengaturan',
      label: 'Pengaturan',
      tooltipTitle: 'Pengaturan Supabase',
      tooltipDescription: 'Status koneksi database Supabase, Auth, Storage, dan panduan setup',
      icon: Settings,
      tone: 'emerald',
      onClick: () => onNavigate('pengaturan-supabase'),
    },
  ];

  return (
    <div className="mx-auto max-w-5xl min-w-0 space-y-5 sm:space-y-6">
      {/* Sapaan Hero BG 1 + 3 Ringkasan Minimal */}
      <section
        aria-label="Ringkasan singkat administrasi"
        className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
      >
        <div aria-hidden="true" className="pondok-accent-line h-1 w-full" />

        <div className="relative min-h-[230px] sm:min-h-[280px] lg:min-h-[320px] overflow-hidden bg-slate-900">
          {/* Layer Background Foto Asli BG 1 (tanpa tint hijau, tanpa overlay menutupi foto, tanpa blur) */}
          <PondokPhoto
            src={PONDOK_MEDIA.adminHero.src}
            alt={PONDOK_MEDIA.adminHero.alt}
            decorative
            priority
            className="pointer-events-none absolute inset-0 h-full w-full"
            imgClassName="h-full w-full object-cover object-[center_45%]"
          />

          {/* Layer Foreground: Panel teks terpisah yang ringkas agar foto panggung tetap terbuka & jelas */}
          <div className="relative z-10 flex min-h-[230px] sm:min-h-[280px] lg:min-h-[320px] flex-col justify-between gap-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex max-w-full items-center gap-3 rounded-xl border border-white/80 bg-white/92 px-3.5 py-2.5 shadow-md dark:border-slate-700/80 dark:bg-slate-950/90">
                <SipondokLogo size="md" className="shrink-0 shadow-xs" />
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                    {todayFormatted}
                    {user?.username ? ` · @${user.username}` : ''}
                  </p>
                  <h2 className="text-base font-bold tracking-tight text-slate-900 sm:text-xl dark:text-white">
                    Assalamu&apos;alaikum, {firstName}
                  </h2>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('tentang-pondok')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/85 bg-white/95 px-3 py-2 text-xs font-semibold text-emerald-800 shadow-md hover:bg-white transition-colors whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-950/90 dark:text-emerald-300 dark:hover:bg-slate-900"
              >
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Profil Pondok</span>
              </button>
            </div>

            <div className="w-fit max-w-full rounded-lg border border-white/80 bg-white/92 px-3 py-1.5 shadow-sm dark:border-slate-700/80 dark:bg-slate-950/90">
              <p className="text-xs font-medium text-slate-800 dark:text-slate-100">
                Pondok Pesantren Ulumul Qur&apos;an Putra · Panel Kendali
                Administrasi Santri
              </p>
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => onNavigate('santri')}
              className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-emerald-200/70 bg-emerald-50/45 px-4 py-3 text-left transition-colors hover:border-emerald-400 hover:bg-emerald-50 dark:border-emerald-900/60 dark:bg-emerald-950/35 dark:hover:border-emerald-700"
            >
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Jumlah Santri
                </p>
                <p className="mt-0.5 font-mono text-lg sm:text-xl font-bold text-slate-900 tabular-nums dark:text-white">
                  {stats?.total_santri ?? 0}
                </p>
                <p className="text-[11px] text-emerald-700 tabular-nums dark:text-emerald-400">
                  {stats?.total_aktif ?? 0} aktif
                </p>
              </div>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-700 border border-emerald-200/70 dark:bg-slate-900 dark:border-emerald-800/60 dark:text-emerald-400">
                <Users className="h-5 w-5" aria-hidden="true" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('tunggakan')}
              className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-red-200/80 bg-red-50/45 px-4 py-3 text-left transition-colors hover:border-red-400 hover:bg-red-50 dark:border-red-900/50 dark:bg-red-950/25 dark:hover:border-red-700"
            >
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Total Tunggakan
                </p>
                <p className="mt-0.5 truncate font-mono text-lg sm:text-xl font-bold text-slate-900 tabular-nums dark:text-white">
                  {formatRupiah(stats?.total_sisa_tunggakan ?? 0)}
                </p>
                <p className="text-[11px] text-[#b91c1c] tabular-nums dark:text-red-400">
                  {stats?.jumlah_tunggakan_aktif ?? 0} tagihan aktif
                </p>
              </div>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#c81e1e] border border-red-200/80 dark:bg-slate-900 dark:border-red-800/60 dark:text-red-400">
                <BellRing className="h-5 w-5" aria-hidden="true" />
              </div>
            </button>

          <button
            type="button"
            onClick={() => onNavigate('pembayaran')}
            className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-emerald-200/70 bg-emerald-50/45 px-4 py-3 text-left transition-colors hover:border-emerald-400 hover:bg-emerald-50 dark:border-emerald-900/60 dark:bg-emerald-950/35 dark:hover:border-emerald-700"
          >
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Pembayaran Bulan Ini
              </p>
              <p className="mt-0.5 truncate font-mono text-lg sm:text-xl font-bold text-emerald-800 tabular-nums dark:text-emerald-400">
                {formatRupiah(stats?.total_pembayaran_sah ?? 0)}
              </p>
              <p className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                {stats?.total_transaksi_pembayaran ?? 0} transaksi sah
              </p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-700 border border-emerald-200/70 dark:bg-slate-900 dark:border-emerald-800/60 dark:text-emerald-400">
              <ReceiptText className="h-5 w-5" aria-hidden="true" />
            </div>
          </button>
          </div>
        </div>
      </section>

      {/* Grid Ikon Menu Utama Admin */}
      <section
        aria-label="Menu utama admin"
        className="min-w-0 rounded-2xl border border-slate-200 bg-white px-3 py-5 sm:px-8 sm:py-8 shadow-xs dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="mb-6 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Menu Utama
          </h3>
          <span className="hidden sm:inline text-[11px] text-slate-400 dark:text-slate-500">
            Arahkan kursor ke ikon untuk deskripsi modul
          </span>
        </div>

        <DashboardIconGrid
          items={adminMenuTiles}
          columnsDesktop={5}
          ariaLabel="Grid menu layanan administrasi"
        />
      </section>
    </div>
  );
}
