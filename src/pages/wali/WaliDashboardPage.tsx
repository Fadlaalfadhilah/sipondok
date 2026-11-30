import { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  Building2,
  CheckCircle2,
  Clock,
  Copy,
  FileSpreadsheet,
  MapPin,
  Megaphone,
  MessageCircle,
  Printer,
  ReceiptText,
  User,
  Wallet,
} from 'lucide-react';
import {
  DashboardIconGrid,
  type DashboardMenuTile,
} from '../../components/ui/DashboardIconGrid';
import { KpiGridSkeleton } from '../../components/ui/LoadingSkeleton';
import { ModalDrawer } from '../../components/ui/ModalDrawer';
import { useToast } from '../../components/ui/ToastProvider';
import { UserAvatar } from '../../components/ui/UserAvatar';
import { useSipondokData } from '../../context/SipondokDataContext';
import type {
  AuthUser,
  PembayaranRow,
  PengumumanPondok,
  TunggakanRow,
  WaliAnakSummary,
  WaliRoute,
} from '../../types/sipondok';
import {
  formatRupiah,
  formatTanggalIndonesia,
  isPastDueDate,
} from '../../utils/sipondokLogic';

interface WaliDashboardPageProps {
  user: AuthUser;
  onNavigate: (route: WaliRoute) => void;
}

const ADMIN_WA_DISPLAY = '0812-3456-7890';
const ADMIN_WA_INTL = '6281234567890';

export function WaliDashboardPage({
  user,
  onNavigate,
}: WaliDashboardPageProps) {
  const {
    getWaliAnak,
    getWaliTunggakan,
    getWaliPembayaran,
    selectedWaliSantriId,
    setSelectedWaliSantriId,
    navigateWithIntent,
    pengumumanList,
  } = useSipondokData();
  const { showToast } = useToast();

  const [anakList, setAnakList] = useState<WaliAnakSummary[]>([]);
  const [tunggakanList, setTunggakanList] = useState<TunggakanRow[]>([]);
  const [pembayaranList, setPembayaranList] = useState<PembayaranRow[]>([]);
  const [selectedSantriId, setSelectedSantriId] = useState<number | null>(
    selectedWaliSantriId
  );
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Modal states
  const [profilOpen, setProfilOpen] = useState(false);
  const [allPembayaranOpen, setAllPembayaranOpen] = useState(false);
  const [selectedPembayaran, setSelectedPembayaran] =
    useState<PembayaranRow | null>(null);
  const [pengumumanModalOpen, setPengumumanModalOpen] = useState(false);
  const [selectedPengumuman, setSelectedPengumuman] =
    useState<PengumumanPondok | null>(null);
  const [infoPesantrenOpen, setInfoPesantrenOpen] = useState(false);
  const [hubungiAdminOpen, setHubungiAdminOpen] = useState(false);

  async function loadData() {
    setLoading(true);
    setErrorMsg('');
    try {
      const [anakRows, tunggakanRows, pembayaranRows] = await Promise.all([
        getWaliAnak(),
        getWaliTunggakan(),
        getWaliPembayaran(),
      ]);
      setAnakList(anakRows);
      setTunggakanList(tunggakanRows);
      setPembayaranList(pembayaranRows);
      if (anakRows.length > 0) {
        const preferred =
          selectedWaliSantriId &&
          anakRows.some((a) => a.id === selectedWaliSantriId)
            ? selectedWaliSantriId
            : anakRows[0].id;
        setSelectedSantriId((prev) =>
          prev && anakRows.some((a) => a.id === prev) ? prev : preferred
        );
        if (
          !selectedWaliSantriId ||
          !anakRows.some((a) => a.id === selectedWaliSantriId)
        ) {
          setSelectedWaliSantriId(preferred);
        }
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal memuat data administrasi anak dari server.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, []);

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl space-y-5">
        <KpiGridSkeleton count={1} />
        <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div
        role="alert"
        className="mx-auto max-w-4xl flex items-start justify-between gap-4 rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-900 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200"
      >
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-700 dark:text-rose-400" />
          <div>
            <p className="font-semibold">Gagal Memuat Data</p>
            <p className="mt-1 text-xs text-rose-800 dark:text-rose-300">
              {errorMsg}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-900 hover:bg-rose-100 dark:border-rose-700 dark:bg-slate-900 dark:text-rose-200"
        >
          Coba Lagi
        </button>
      </div>
    );
  }

  if (anakList.length === 0) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
        <User
          className="mx-auto h-10 w-10 text-slate-400"
          aria-hidden="true"
        />
        <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">
          Akun Wali Belum Terhubung ke Data Santri
        </h2>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          Assalamu&apos;alaikum Ayah/Bunda {user.nama_lengkap}, silakan hubungi Staf Administrasi untuk menautkan data putra Anda.
        </p>
      </div>
    );
  }

  const santri =
    anakList.find((a) => a.id === selectedSantriId) ?? anakList[0];

  const tunggakanAnak = tunggakanList.filter((t) => t.santri_id === santri.id);
  const tunggakanBelumLunas = tunggakanAnak.filter(
    (t) => t.status_lunas !== 'lunas' && Number(t.sisa_nominal) > 0
  );
  const totalTunggakan = tunggakanBelumLunas.reduce(
    (acc, t) => acc + Number(t.sisa_nominal),
    0
  );
  const adaLewatBatas = tunggakanBelumLunas.some((t) => isPastDueDate(t));
  const allPembayaranAnak = pembayaranList.filter(
    (p) => p.santri_id === santri.id
  );

  const waTemplate = `Assalamu'alaikum Admin SIPONDOK, saya ${user.nama_lengkap} wali dari santri ${santri.nama_santri} (${santri.nomor_induk} / ${santri.kelas}) ingin mengonfirmasi administrasi putra kami.`;

  const waliMenuTiles: DashboardMenuTile[] = [
    {
      id: 'profil-anak',
      label: 'Profil Anak',
      tooltipTitle: 'Profil Lengkap Santri',
      tooltipDescription: 'Lihat NIS, kelas, status aktif, dan kontak wali terdaftar',
      icon: User,
      tone: 'emerald',
      onClick: () => setProfilOpen(true),
    },
    {
      id: 'info-tagihan',
      label: 'Informasi Tagihan',
      tooltipTitle: 'Informasi Tagihan',
      tooltipDescription: 'Cek rincian tagihan berjalan dan cara bayar VA BSI',
      icon: FileSpreadsheet,
      tone: 'gold',
      onClick: () => onNavigate('wali-tunggakan'),
    },
    {
      id: 'riwayat-bayar',
      label: 'Riwayat Pembayaran',
      tooltipTitle: 'Riwayat Pembayaran',
      tooltipDescription: 'Lihat pembayaran sah dan cetak ulang kuitansi santri',
      icon: ReceiptText,
      tone: 'emerald',
      onClick: () => setAllPembayaranOpen(true),
    },
    {
      id: 'tabungan-anak',
      label: 'Tabungan Anak',
      tooltipTitle: 'Tabungan Anak',
      tooltipDescription: 'Pantau saldo tabungan uang saku santri terkini',
      icon: Wallet,
      tone: 'emerald',
      onClick: () => onNavigate('wali-tabungan'),
    },
    {
      id: 'riwayat-tabungan',
      label: 'Riwayat Tabungan',
      tooltipTitle: 'Riwayat Mutasi Tabungan',
      tooltipDescription: 'Lihat catatan setoran dan penarikan uang saku anak',
      icon: ArrowLeftRight,
      tone: 'emerald',
      onClick: () =>
        navigateWithIntent('wali-tabungan', { waliTabunganFocus: true }),
    },
    {
      id: 'pengumuman',
      label: 'Pengumuman',
      tooltipTitle: 'Pengumuman Pesantren',
      tooltipDescription: 'Baca informasi resmi kegiatan dan administrasi pondok',
      icon: Megaphone,
      tone: 'gold',
      onClick: () => {
        setSelectedPengumuman(null);
        setPengumumanModalOpen(true);
      },
    },
    {
      id: 'info-pesantren',
      label: 'Informasi Pesantren',
      tooltipTitle: 'Informasi Pesantren',
      tooltipDescription: 'Jam layanan kantor, lokasi, dan panduan pembayaran VA BSI',
      icon: Building2,
      tone: 'emerald',
      onClick: () => setInfoPesantrenOpen(true),
    },
    {
      id: 'hubungi-admin',
      label: 'Hubungi Admin',
      tooltipTitle: 'Hubungi Admin Pondok',
      tooltipDescription: 'Kirim pesan WhatsApp atau lihat jadwal konsultasi staf',
      icon: MessageCircle,
      tone: 'emerald',
      onClick: () => setHubungiAdminOpen(true),
    },
  ];

  return (
    <div className="mx-auto max-w-4xl min-w-0 space-y-5 sm:space-y-6">
      {/* Kartu Profil Santri & Status Pembayaran */}
      <section
        aria-label="Profil santri dan status pembayaran"
        className="min-w-0 rounded-2xl border border-emerald-200/80 bg-white p-4 sm:p-5 shadow-xs dark:border-emerald-900/60 dark:bg-slate-900"
      >
        <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3.5">
            <UserAvatar
              name={santri.nama_santri}
              src={santri.foto_santri}
              seed={santri.nomor_induk}
              size="lg"
              alt={`Foto santri ${santri.nama_santri}`}
            />
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                Assalamu&apos;alaikum, Ayah/Bunda · {user.nama_lengkap}
              </p>
              <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <h2 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl dark:text-white">
                  {santri.nama_santri}
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-mono font-medium text-emerald-700 dark:text-emerald-400">
                  {santri.nomor_induk}
                </span>{' '}
                · Kelas {santri.kelas} ·{' '}
                <span className="capitalize font-medium text-slate-700 dark:text-slate-200">
                  Status {santri.status_aktif}
                </span>
              </p>
            </div>
          </div>

          <div className="w-full sm:w-auto shrink-0 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/60">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Status Pembayaran
            </p>
            {totalTunggakan === 0 ? (
              <p className="mt-0.5 inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>Lunas / Tertib</span>
              </p>
            ) : adaLewatBatas ? (
              <p className="mt-0.5 inline-flex items-center gap-1.5 font-semibold text-rose-700 tabular-nums dark:text-rose-400">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>Tunggakan {formatRupiah(totalTunggakan)}</span>
              </p>
            ) : (
              <p className="mt-0.5 font-semibold text-amber-700 tabular-nums dark:text-amber-400">
                {tunggakanBelumLunas.length} Tagihan ·{' '}
                {formatRupiah(totalTunggakan)}
              </p>
            )}
          </div>
        </div>

        {/* Ringkasan Profil Santri (Akses Lihat Saja — Dikelola Admin) */}
        <div className="mt-4 grid grid-cols-1 gap-2.5 border-t border-slate-100 pt-3.5 text-xs sm:grid-cols-3 dark:border-slate-800">
          <div className="min-w-0">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Wali Terdaftar
            </p>
            <p className="mt-0.5 truncate font-medium text-slate-800 dark:text-slate-200">
              {santri.nama_wali}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              No. WhatsApp Wali
            </p>
            <p className="mt-0.5 font-mono text-slate-800 tabular-nums dark:text-slate-200">
              {santri.no_wa_wali || '-'}
            </p>
          </div>
          <div className="flex items-center justify-between gap-2 sm:justify-end">
            <div className="min-w-0 sm:text-right">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Saldo Tabungan
              </p>
              <p className="mt-0.5 font-mono font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                {formatRupiah(Number(santri.saldo_tabungan))}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setProfilOpen(true)}
              className="shrink-0 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100 transition-colors dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-900/50"
            >
              Profil Lengkap
            </button>
          </div>
        </div>

        {/* Pemilih Putra (jika lebih dari 1 anak) */}
        {anakList.length > 1 && (
          <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3.5 dark:border-slate-800">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Pilih Putra ({anakList.length}):
            </span>
            {anakList.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => {
                  setSelectedSantriId(a.id);
                  setSelectedWaliSantriId(a.id);
                }}
                className={`inline-flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  a.id === santri.id
                    ? 'bg-emerald-700 text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                <UserAvatar
                  name={a.nama_santri}
                  src={a.foto_santri}
                  seed={a.nomor_induk}
                  size="xs"
                />
                <span>
                  {a.nama_santri} ({a.kelas})
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Grid 8 Ikon Menu Layanan Wali Santri */}
      <section
        aria-label="Menu layanan wali santri"
        className="min-w-0 rounded-2xl border border-slate-200 bg-white px-3 py-5 sm:px-8 sm:py-8 shadow-xs dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="mb-5 sm:mb-6 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Layanan Portal Wali
          </h3>
          <span className="hidden sm:inline text-[11px] text-slate-400 dark:text-slate-500">
            Arahkan kursor atau sentuh ikon untuk membuka layanan
          </span>
        </div>

        <DashboardIconGrid
          items={waliMenuTiles}
          columnsDesktop={4}
          ariaLabel="Grid menu layanan wali santri"
        />
      </section>

      {/* Modal Detail Profil Santri */}
      <ModalDrawer
        open={profilOpen}
        onClose={() => setProfilOpen(false)}
        title="Profil Lengkap Santri"
        subtitle={`Nomor Induk ${santri.nomor_induk}`}
        variant="modal"
      >
        <div className="space-y-4">
          <div className="flex items-center gap-3.5 rounded-xl border border-emerald-200/70 bg-emerald-50/50 p-3.5 dark:border-emerald-900/60 dark:bg-emerald-950/30">
            <UserAvatar
              name={santri.nama_santri}
              src={santri.foto_santri}
              seed={santri.nomor_induk}
              size="lg"
              alt={`Foto santri ${santri.nama_santri}`}
            />
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                {santri.nama_santri}
              </p>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                <span className="font-mono text-emerald-700 dark:text-emerald-400">
                  {santri.nomor_induk}
                </span>{' '}
                · Kelas {santri.kelas}
              </p>
              <p className="mt-0.5 text-[11px] capitalize text-emerald-700 dark:text-emerald-400">
                Status: {santri.status_aktif}
              </p>
            </div>
          </div>

          <dl className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-slate-500 dark:text-slate-400">Nama Santri</dt>
              <dd className="text-right font-semibold text-slate-900 dark:text-slate-100">
                {santri.nama_santri}
              </dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-slate-500 dark:text-slate-400">Nomor Induk</dt>
              <dd className="text-right font-mono font-medium text-emerald-700 dark:text-emerald-400">
                {santri.nomor_induk}
              </dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-slate-500 dark:text-slate-400">Kelas</dt>
              <dd className="text-right font-medium text-slate-900 dark:text-slate-100">
                {santri.kelas}
              </dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-slate-500 dark:text-slate-400">Status Santri</dt>
              <dd className="text-right font-medium capitalize text-emerald-700 dark:text-emerald-400">
                {santri.status_aktif}
              </dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-slate-500 dark:text-slate-400">
                Wali Penanggung Jawab
              </dt>
              <dd className="text-right font-medium text-slate-900 dark:text-slate-100">
                {santri.nama_wali}
              </dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-slate-500 dark:text-slate-400">
                No. WhatsApp Terdaftar
              </dt>
              <dd className="text-right font-mono text-slate-900 dark:text-slate-100">
                {santri.no_wa_wali || '-'}
              </dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-slate-500 dark:text-slate-400">
                Saldo Tabungan
              </dt>
              <dd className="text-right font-mono font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                {formatRupiah(Number(santri.saldo_tabungan))}
              </dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-slate-500 dark:text-slate-400">
                Transaksi Tabungan Terakhir
              </dt>
              <dd className="text-right tabular-nums text-slate-800 dark:text-slate-200">
                {santri.terakhir_tabungan
                  ? formatTanggalIndonesia(santri.terakhir_tabungan)
                  : 'Belum ada mutasi'}
              </dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-slate-500 dark:text-slate-400">
                Sisa Tunggakan Aktif
              </dt>
              <dd className="text-right font-mono font-semibold text-amber-700 tabular-nums dark:text-amber-400">
                {formatRupiah(totalTunggakan)}
              </dd>
            </div>
          </dl>

          <p className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
            Data profil santri dikelola oleh Staf Administrasi Pesantren. Hubungi kantor administrasi apabila terdapat pembaruan kelas, foto, atau data wali.
          </p>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                setProfilOpen(false);
                onNavigate('wali-tunggakan');
              }}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Cek Tagihan Anak
            </button>
            <button
              type="button"
              onClick={() => setProfilOpen(false)}
              className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 transition-colors"
            >
              Tutup
            </button>
          </div>
        </div>
      </ModalDrawer>

      {/* Modal Semua Riwayat Pembayaran Putra */}
      <ModalDrawer
        open={allPembayaranOpen}
        onClose={() => setAllPembayaranOpen(false)}
        title={`Riwayat Pembayaran — ${santri.nama_santri}`}
        subtitle={`${allPembayaranAnak.length} transaksi tercatat`}
        variant="modal"
      >
        <div className="space-y-3">
          {allPembayaranAnak.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Belum ada catatan pembayaran sah untuk santri ini.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {allPembayaranAnak.map((p) => (
                <li
                  key={p.id}
                  className="flex flex-col gap-2 py-3 text-xs sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      {p.jenis_pembayaran}
                    </p>
                    <p className="mt-0.5 text-slate-500 break-words dark:text-slate-400">
                      {p.metode_pembayaran} ·{' '}
                      {formatTanggalIndonesia(p.tanggal_bayar)} ·{' '}
                      <span className="font-mono">{p.nomor_kuitansi}</span>
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2.5 sm:justify-end shrink-0">
                    <span className="font-mono font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                      {formatRupiah(Number(p.nominal))}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAllPembayaranOpen(false);
                        setSelectedPembayaran(p);
                      }}
                      className="rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      Kuitansi
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="flex justify-end border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setAllPembayaranOpen(false)}
              className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 transition-colors"
            >
              Tutup
            </button>
          </div>
        </div>
      </ModalDrawer>

      {/* Modal Detail Kuitansi Pembayaran */}
      <ModalDrawer
        open={selectedPembayaran !== null}
        onClose={() => setSelectedPembayaran(null)}
        title="Rincian Kuitansi Pembayaran"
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
                Nominal Dibayarkan
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-emerald-950 tabular-nums dark:text-white">
                {formatRupiah(Number(selectedPembayaran.nominal))}
              </p>
            </div>

            <dl className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500 dark:text-slate-400">Santri</dt>
                <dd className="font-medium text-slate-900 dark:text-slate-100">
                  {selectedPembayaran.nama_santri} ({selectedPembayaran.nomor_induk})
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500 dark:text-slate-400">
                  Jenis Pembayaran
                </dt>
                <dd className="font-medium text-slate-900 dark:text-slate-100">
                  {selectedPembayaran.jenis_pembayaran}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500 dark:text-slate-400">Metode</dt>
                <dd className="text-slate-900 dark:text-slate-100">
                  {selectedPembayaran.metode_pembayaran}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500 dark:text-slate-400">
                  Tanggal Bayar
                </dt>
                <dd className="tabular-nums text-slate-900 dark:text-slate-100">
                  {formatTanggalIndonesia(selectedPembayaran.tanggal_bayar)}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500 dark:text-slate-400">
                  Petugas Administrasi
                </dt>
                <dd className="text-slate-900 dark:text-slate-100">
                  {selectedPembayaran.nama_petugas ?? 'Staf Administrasi'}
                </dd>
              </div>
            </dl>

            <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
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
                onClick={() => setSelectedPembayaran(null)}
                className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 transition-colors"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </ModalDrawer>

      {/* Modal Daftar & Detail Pengumuman Pesantren */}
      <ModalDrawer
        open={pengumumanModalOpen}
        onClose={() => {
          setPengumumanModalOpen(false);
          setSelectedPengumuman(null);
        }}
        title={
          selectedPengumuman
            ? selectedPengumuman.judul
            : 'Pengumuman Pondok Pesantren'
        }
        subtitle={
          selectedPengumuman
            ? `${selectedPengumuman.kategori} · ${formatTanggalIndonesia(selectedPengumuman.tanggal)}`
            : `${pengumumanList.length} informasi aktif`
        }
        variant="modal"
      >
        {selectedPengumuman ? (
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              {selectedPengumuman.isi}
            </p>
            <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setSelectedPengumuman(null)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Kembali ke Daftar
              </button>
              <button
                type="button"
                onClick={() => {
                  setPengumumanModalOpen(false);
                  setSelectedPengumuman(null);
                }}
                className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 transition-colors"
              >
                Tutup
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {pengumumanList.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                Belum ada pengumuman pesantren saat ini.
              </p>
            ) : (
              <div className="space-y-2.5">
                {pengumumanList.map((ann) => (
                  <button
                    key={ann.id}
                    type="button"
                    onClick={() => setSelectedPengumuman(ann)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-left transition-colors hover:border-emerald-300 hover:bg-emerald-50/40 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-emerald-700"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        {ann.kategori}
                      </span>
                      <span className="tabular-nums text-slate-500 dark:text-slate-400">
                        {formatTanggalIndonesia(ann.tanggal)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                      {ann.judul}
                    </p>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                      {ann.isi}
                    </p>
                  </button>
                ))}
              </div>
            )}

            <div className="flex justify-end border-t border-slate-200 pt-4 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setPengumumanModalOpen(false)}
                className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 transition-colors"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </ModalDrawer>

      {/* Modal Informasi Pesantren */}
      <ModalDrawer
        open={infoPesantrenOpen}
        onClose={() => setInfoPesantrenOpen(false)}
        title="Informasi Pondok Pesantren"
        subtitle="Pondok Pesantren Ulumul Qur'an Putra"
        variant="modal"
      >
        <div className="space-y-4 text-xs">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2 dark:border-emerald-800/60 dark:bg-emerald-950/30">
            <p className="flex items-center gap-2 font-semibold text-emerald-900 dark:text-emerald-300">
              <MapPin className="h-4 w-4 shrink-0" />
              <span>Kantor Tata Usaha &amp; Administrasi Santri</span>
            </p>
            <p className="leading-relaxed text-slate-700 dark:text-slate-300">
              Kompleks Pondok Pesantren Ulumul Qur&apos;an Putra — Layanan pembayaran tunai, penarikan/setoran tabungan santri, dan verifikasi administrasi.
            </p>
          </div>

          <dl className="divide-y divide-slate-100 dark:divide-slate-800">
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                <Clock className="h-3.5 w-3.5" />
                <span>Jam Layanan Kantor</span>
              </dt>
              <dd className="text-right font-medium text-slate-900 dark:text-slate-100">
                Sabtu – Kamis · 08.00 – 15.30 WIB
              </dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-slate-500 dark:text-slate-400">
                Pembayaran Otomatis
              </dt>
              <dd className="text-right font-medium text-emerald-700 dark:text-emerald-400">
                Virtual Account Bank Syariah Indonesia (BSI)
              </dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-slate-500 dark:text-slate-400">
                Kunjungan Wali Santri
              </dt>
              <dd className="text-right text-slate-900 dark:text-slate-100">
                Ahad · 09.00 – 16.00 WIB
              </dd>
            </div>
          </dl>

          <div className="flex justify-end border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setInfoPesantrenOpen(false)}
              className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 transition-colors"
            >
              Tutup
            </button>
          </div>
        </div>
      </ModalDrawer>

      {/* Modal Hubungi Admin */}
      <ModalDrawer
        open={hubungiAdminOpen}
        onClose={() => setHubungiAdminOpen(false)}
        title="Hubungi Staf Administrasi"
        subtitle="Layanan informasi tagihan, pembayaran, & tabungan"
        variant="modal"
      >
        <div className="space-y-4 text-xs">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5 dark:border-slate-800 dark:bg-slate-800/60">
            <p className="text-slate-500 dark:text-slate-400">
              WhatsApp Resmi Tata Usaha Putra
            </p>
            <p className="font-mono text-base font-bold text-emerald-800 dark:text-emerald-400">
              {ADMIN_WA_DISPLAY}
            </p>
            <p className="text-slate-600 dark:text-slate-300">
              Aktif pada hari kerja Sabtu – Kamis pukul 08.00 – 15.30 WIB.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
            <p className="font-medium text-slate-700 dark:text-slate-200">
              Format Pesan Konfirmasi Siap Kirim:
            </p>
            <p className="mt-1.5 rounded-lg bg-slate-50 p-2.5 text-slate-600 leading-relaxed dark:bg-slate-800/70 dark:text-slate-300">
              {waTemplate}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(waTemplate);
                showToast({
                  variant: 'success',
                  title: 'Pesan Disalin',
                  message: 'Template pesan konfirmasi siap ditempel di WhatsApp.',
                });
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Salin Pesan</span>
            </button>

            <a
              href={`https://wa.me/${ADMIN_WA_INTL}?text=${encodeURIComponent(waTemplate)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 font-medium text-white hover:bg-emerald-800 transition-colors"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>Chat WhatsApp Admin</span>
            </a>
          </div>
        </div>
      </ModalDrawer>
    </div>
  );
}
