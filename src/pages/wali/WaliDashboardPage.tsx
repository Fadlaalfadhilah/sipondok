import { useEffect, useState, type FormEvent } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Building2,
  CheckCircle2,
  Clock,
  Copy,
  FileSpreadsheet,
  HelpCircle,
  KeyRound,
  Link2,
  MapPin,
  Megaphone,
  MessageCircle,
  Printer,
  ReceiptText,
  ShieldCheck,
  User,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import {
  Card,
  CardAction,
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
import { Label } from '../../components/ui/label';
import { KpiGridSkeleton } from '../../components/ui/LoadingSkeleton';
import { ModalDrawer } from '../../components/ui/ModalDrawer';
import { PondokPhoto } from '../../components/ui/PondokPhoto';
import { SipondokLogo } from '../../components/ui/SipondokLogo';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui/table';
import { useToast } from '../../components/ui/ToastProvider';
import { UserAvatar } from '../../components/ui/UserAvatar';
import { PONDOK_MEDIA } from '../../constants/pondokMedia';
import { useSipondokData } from '../../context/SipondokDataContext';
import { supabase } from '../../lib/supabase';
import { supabaseServerApi } from '../../services/supabaseApi';
import type {
  AuthUser,
  PembayaranRow,
  PengumumanPondok,
  TunggakanRow,
  WaliAnakSummary,
  WaliLinkRequest,
  WaliRoute,
} from '../../types/sipondok';
import {
  calculateWaliPaymentProgress,
  formatRupiah,
  formatTanggalIndonesia,
  getStatusVerifikasiLabel,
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
    routeIntent,
    navigateWithIntent,
    clearRouteIntent,
    pengumumanList,
  } = useSipondokData();
  const { showToast } = useToast();
  const shouldReduceMotion = useReducedMotion();

  const [anakList, setAnakList] = useState<WaliAnakSummary[]>([]);
  const [tunggakanList, setTunggakanList] = useState<TunggakanRow[]>([]);
  const [pembayaranList, setPembayaranList] = useState<PembayaranRow[]>([]);
  const [selectedSantriId, setSelectedSantriId] = useState<number | null>(
    selectedWaliSantriId
  );
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [linkRequests, setLinkRequests] = useState<WaliLinkRequest[]>([]);
  const [linkNis, setLinkNis] = useState('');
  const [linkCode, setLinkCode] = useState('');
  const [linkNotes, setLinkNotes] = useState('');
  const [requestAdminApprovalOnly, setRequestAdminApprovalOnly] =
    useState(false);
  const [submittingLink, setSubmittingLink] = useState(false);
  const [linkError, setLinkError] = useState('');
  const [linkModalOpen, setLinkModalOpen] = useState(false);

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

  async function refreshLinkRequests() {
    if (!supabase) return;
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session?.access_token) return;
    const reqRes = await supabaseServerApi
      .getWaliLinkRequests(session.access_token)
      .catch(() => ({ requests: [] as WaliLinkRequest[] }));
    setLinkRequests(reqRes.requests);
  }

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
      await refreshLinkRequests();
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

  useEffect(() => {
    if (!loading && routeIntent?.openPengumumanModal) {
      setSelectedPengumuman(null);
      setPengumumanModalOpen(true);
      clearRouteIntent();
    }
  }, [loading, routeIntent, clearRouteIntent]);

  async function handleSubmitLinkSantri(e: FormEvent) {
    e.preventDefault();
    setLinkError('');

    const cleanNis = linkNis.trim();
    const cleanCode = requestAdminApprovalOnly ? '' : linkCode.trim();

    if (cleanNis.length < 2) {
      setLinkError('Masukkan Nomor Induk Santri (NIS) putra Anda.');
      return;
    }

    if (!requestAdminApprovalOnly && cleanCode.length === 0) {
      setLinkError(
        'Masukkan Kode Verifikasi Pondok atau centang opsi pengajuan persetujuan Admin.'
      );
      return;
    }

    if (!supabase) {
      setLinkError('Konfigurasi Supabase belum lengkap.');
      return;
    }

    setSubmittingLink(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error(
          'Sesi login Anda tidak ditemukan. Silakan masuk ulang.'
        );
      }

      const res = await supabaseServerApi.submitWaliLinkRequest(
        session.access_token,
        {
          nomor_induk: cleanNis,
          kode_verifikasi: cleanCode || undefined,
          catatan_wali: linkNotes.trim() || undefined,
        }
      );

      setLinkNis('');
      setLinkCode('');
      setLinkNotes('');
      setRequestAdminApprovalOnly(false);

      if (res.linked) {
        setLinkModalOpen(false);
        showToast({
          variant: 'success',
          title: 'Santri Berhasil Dihubungkan',
          message: res.message,
        });
        await loadData();
      } else {
        showToast({
          variant: 'info',
          title: 'Menunggu Persetujuan Admin',
          message: res.message,
        });
        await refreshLinkRequests();
      }
    } catch (err) {
      setLinkError(
        err instanceof Error
          ? err.message
          : 'Gagal memproses verifikasi penautan santri.'
      );
    } finally {
      setSubmittingLink(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-5">
        <KpiGridSkeleton count={3} />
        <div className="luxury-skeleton h-64 rounded-2xl border border-[#E5DCCB]" />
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
            <p className="font-bold">Gagal Memuat Data</p>
            <p className="mt-1 text-xs opacity-90">{errorMsg}</p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={() => void loadData()}>
          Coba Lagi
        </Button>
      </div>
    );
  }

  const pendingRequests = linkRequests.filter((r) => r.status === 'menunggu');
  const rejectedRequests = linkRequests.filter((r) => r.status === 'ditolak');

  const pengumumanModalNode = (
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
          <p className="text-sm leading-relaxed text-foreground">
            {selectedPengumuman.isi}
          </p>
          <div className="flex items-center justify-between gap-2 border-t border-border/70 pt-4">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSelectedPengumuman(null)}
            >
              Kembali ke Daftar
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setPengumumanModalOpen(false);
                setSelectedPengumuman(null);
              }}
            >
              Tutup
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-1 overflow-hidden rounded-2xl border border-[#C6A66B]/35 bg-gradient-to-br from-[#123D32] via-[#194B3C] to-[#0B261F] text-white shadow-md sm:grid-cols-12">
            <div className="flex flex-col justify-center p-4 sm:col-span-7">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#C6A66B]">
                Warta Resmi Pesantren
              </p>
              <p className="mt-1 text-xs leading-relaxed text-white/85">
                Agenda keagamaan, kalender akademik KMI, dan pemberitahuan
                administrasi pondok.
              </p>
            </div>
            <div className="h-24 sm:col-span-5 sm:h-auto">
              <PondokPhoto
                src={PONDOK_MEDIA.kegiatanPanggung.src}
                alt={PONDOK_MEDIA.kegiatanPanggung.alt}
                className="h-full w-full"
                imgClassName="h-full w-full object-cover object-[78%_22%]"
              />
            </div>
          </div>

          {pengumumanList.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              Belum ada pengumuman pesantren saat ini.
            </p>
          ) : (
            <div className="space-y-2.5">
              {pengumumanList.map((ann) => (
                <button
                  key={ann.id}
                  type="button"
                  onClick={() => setSelectedPengumuman(ann)}
                  className="institutional-inset w-full rounded-xl p-4 text-left transition-all hover:border-[#C6A66B]"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold uppercase tracking-wider text-[#8C6D32] dark:text-[#C6A66B]">
                      {ann.kategori}
                    </span>
                    <span className="tabular-nums text-muted-foreground">
                      {formatTanggalIndonesia(ann.tanggal)}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-bold text-foreground">
                    {ann.judul}
                  </p>
                  <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                    {ann.isi}
                  </p>
                </button>
              ))}
            </div>
          )}

          <div className="flex justify-end border-t border-border pt-4">
            <Button size="sm" onClick={() => setPengumumanModalOpen(false)}>
              Tutup
            </Button>
          </div>
        </div>
      )}
    </ModalDrawer>
  );

  if (anakList.length === 0) {
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <Card className="overflow-hidden rounded-2xl">
          <div aria-hidden="true" className="pondok-accent-line h-[2px] w-full" />
          <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3.5">
              <SipondokLogo size="md" />
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#8C6D32] dark:text-[#C6A66B]">
                  Assalamu&apos;alaikum, {user.nama_lengkap} (@{user.username})
                </p>
                <h2 className="mt-0.5 text-lg font-bold text-foreground sm:text-xl">
                  Hubungkan Akun dengan Data Santri
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Untuk menjaga privasi pesantren, akun wali wajib diverifikasi
                  sebelum mengakses tagihan &amp; tabungan santri.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => onNavigate('wali-tentang-pondok')}
              >
                <BookOpen className="h-3.5 w-3.5 text-[#8C6D32] dark:text-[#C6A66B]" />
                <span>Tentang Pondok</span>
              </Button>
              <Button size="sm" onClick={() => void loadData()}>
                Periksa Status Terbaru
              </Button>
            </div>
          </CardContent>
        </Card>

        {pendingRequests.length > 0 && (
          <Card className="rounded-2xl border-[#C6A66B]/45 p-5">
            <div className="flex items-start gap-3">
              <Clock className="mt-0.5 h-5 w-5 shrink-0 text-[#8C6D32] dark:text-[#C6A66B]" />
              <div className="min-w-0 flex-1 space-y-2">
                <h3 className="text-sm font-bold text-foreground">
                  Pengajuan Sedang Menunggu Persetujuan Admin
                </h3>
                <p className="text-xs text-muted-foreground">
                  Permintaan penautan santri Anda sudah diterima dan sedang
                  ditinjau Staf Administrasi Pondok.
                </p>
                <div className="space-y-2 pt-1">
                  {pendingRequests.map((req) => (
                    <div
                      key={req.id}
                      className="institutional-inset flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-bold text-foreground tabular-nums">
                          NIS: {req.nomor_induk_input}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Diajukan{' '}
                          {formatTanggalIndonesia(req.created_at.slice(0, 10))}
                          {req.catatan_wali
                            ? ` · Catatan: ${req.catatan_wali}`
                            : ''}
                        </p>
                      </div>
                      <Badge variant="gold">
                        <Clock className="h-3 w-3" />
                        Menunggu Admin
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Card>
        )}

        {rejectedRequests.length > 0 && (
          <Card className="rounded-2xl border-[#762F3B]/40 bg-[#762F3B]/10 p-4">
            <div className="flex items-start gap-2.5 text-xs text-[#762F3B] dark:text-[#E89AA6]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="space-y-1">
                <p className="font-bold">
                  Pengajuan Sebelumnya Tidak Disetujui
                </p>
                {rejectedRequests.map((req) => (
                  <p key={req.id}>
                    NIS{' '}
                    <span className="font-bold tabular-nums">
                      {req.nomor_induk_input}
                    </span>
                    : {req.catatan_admin || 'Ditolak oleh Admin.'}
                  </p>
                ))}
              </div>
            </div>
          </Card>
        )}

        <Card className="rounded-2xl">
          <CardHeader className="border-b border-border/70">
            <div className="flex items-start gap-2.5">
              <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-[#8C6D32] dark:text-[#C6A66B]" />
              <div>
                <CardTitle>Verifikasi Nomor Induk &amp; Kode Pondok</CardTitle>
                <CardDescription className="mt-0.5">
                  Masukkan NIS putra Anda beserta Kode Verifikasi dari pondok,
                  atau ajukan persetujuan Admin jika belum memiliki kode.
                </CardDescription>
              </div>
            </div>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleSubmitLinkSantri} className="space-y-4">
              {linkError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-[#762F3B]/40 bg-[#762F3B]/10 px-3 py-2.5 text-xs text-[#762F3B] dark:text-[#E89AA6]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{linkError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="wali-link-nis" className="mb-1.5 block">
                    Nomor Induk Santri (NIS)
                  </Label>
                  <Input
                    id="wali-link-nis"
                    type="text"
                    required
                    value={linkNis}
                    onChange={(e) => setLinkNis(e.target.value)}
                    placeholder="Contoh: 20261001"
                    className="tabular-nums"
                  />
                </div>

                <div>
                  <Label htmlFor="wali-link-code" className="mb-1.5 block">
                    Kode Verifikasi Pondok
                  </Label>
                  <Input
                    id="wali-link-code"
                    type="text"
                    disabled={requestAdminApprovalOnly}
                    value={requestAdminApprovalOnly ? '' : linkCode}
                    onChange={(e) => setLinkCode(e.target.value.toUpperCase())}
                    placeholder={
                      requestAdminApprovalOnly
                        ? 'Menunggu persetujuan Admin'
                        : 'Contoh: UQ-8A4K2M'
                    }
                    className="uppercase"
                  />
                </div>
              </div>

              <label className="institutional-inset flex cursor-pointer items-start gap-2.5 rounded-xl px-3.5 py-3 text-xs text-foreground">
                <input
                  type="checkbox"
                  checked={requestAdminApprovalOnly}
                  onChange={(e) =>
                    setRequestAdminApprovalOnly(e.target.checked)
                  }
                  className="mt-0.5 h-4 w-4 rounded border-[#123D32] text-primary"
                />
                <span>
                  Saya belum memiliki Kode Verifikasi Pondok —{' '}
                  <strong>kirim pengajuan untuk disetujui Admin pondok</strong>.
                </span>
              </label>

              <div>
                <Label htmlFor="wali-link-notes" className="mb-1.5 block">
                  Catatan untuk Staf Administrasi (Opsional)
                </Label>
                <Input
                  id="wali-link-notes"
                  type="text"
                  value={linkNotes}
                  onChange={(e) => setLinkNotes(e.target.value)}
                  placeholder="Contoh: Ayah kandung dari ananda kelas VII A"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <a
                  href={`https://wa.me/${ADMIN_WA_INTL}?text=${encodeURIComponent(
                    `Assalamu'alaikum Admin SIPONDOK, saya ${user.nama_lengkap} (@${user.username}) memohon kode verifikasi / persetujuan penautan akun wali santri.`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>Hubungi Admin ({ADMIN_WA_DISPLAY})</span>
                </a>

                <Button type="submit" size="lg" disabled={submittingLink}>
                  <ShieldCheck className="h-4 w-4" />
                  <span>
                    {submittingLink
                      ? 'Memproses...'
                      : requestAdminApprovalOnly
                        ? 'Ajukan Persetujuan Admin'
                        : 'Verifikasi & Hubungkan Santri'}
                  </span>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
        {pengumumanModalNode}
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
  const progress = calculateWaliPaymentProgress({
    tunggakanAnak,
    pembayaranAnak: allPembayaranAnak,
  });

  const waTemplate = `Assalamu'alaikum Admin SIPONDOK, saya ${user.nama_lengkap} wali dari santri ${santri.nama_santri} (${santri.nomor_induk} / ${santri.kelas}) ingin mengonfirmasi administrasi putra kami.`;

  const todayFormatted = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  return (
    <div className="mx-auto max-w-6xl min-w-0 space-y-4 sm:space-y-5">
      {/* 1. EMERALD GREETING HERO */}
      <section
        aria-label="Sambutan dan ringkasan administrasi putra"
        className="rounded-2xl border border-[#C6A66B]/30 bg-gradient-to-br from-[#123D32] via-[#194B3C] to-[#0B261F] px-4 py-4 text-white shadow-md sm:px-6 sm:py-5"
      >
        <p
          dir="rtl"
          lang="ar"
          className="text-center text-base font-bold tracking-wide text-[#C6A66B] sm:text-lg"
        >
          المَعْهَدُ الإِسْلَامِيُّ عُلُوْمُ القُرْآنِ
        </p>

        <div className="mt-2.5 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div className="min-w-0">
            <p className="text-xs text-white/80">Assalamu&apos;alaikum,</p>
            <h2 className="truncate text-xl font-bold tracking-tight text-white sm:text-2xl">
              {user.nama_lengkap}
            </h2>
            <p className="mt-0.5 text-[11px] text-white/75 tabular-nums">
              {todayFormatted}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
            <button
              type="button"
              onClick={() => setProfilOpen(true)}
              className="flex min-w-0 items-center gap-2 rounded-xl border border-[#C6A66B]/30 bg-[#0B261F]/55 px-2.5 py-1.5 text-left transition-all hover:border-[#C6A66B]/60 hover:bg-[#0B261F]/80 cursor-pointer"
            >
              <UserAvatar
                name={santri.nama_santri}
                src={santri.foto_santri}
                seed={santri.nomor_induk}
                size="xs"
                alt={`Foto santri ${santri.nama_santri}`}
              />
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-white">
                  {santri.nama_santri}
                </p>
                <p className="truncate text-[10px] text-[#C6A66B] tabular-nums">
                  NIS {santri.nomor_induk} · {santri.kelas}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setLinkError('');
                setLinkModalOpen(true);
              }}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border border-[#C6A66B]/35 bg-[#0B261F]/45 px-2.5 text-[11px] font-semibold text-white transition-all hover:border-[#C6A66B] hover:bg-[#0B261F]/70 cursor-pointer"
            >
              <Link2 className="h-3.5 w-3.5 text-[#C6A66B]" />
              <span>Tautkan Santri</span>
            </button>
          </div>
        </div>

        {(anakList.length > 1 || pendingRequests.length > 0) && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-white/18 pt-2.5">
            {anakList.length > 1 &&
              anakList.map((a) => {
                const active = a.id === santri.id;
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => {
                      setSelectedSantriId(a.id);
                      setSelectedWaliSantriId(a.id);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-all cursor-pointer ${
                      active
                        ? 'border-[#C6A66B] bg-[#FFFDF8] text-[#123D32] shadow-xs'
                        : 'border-white/25 bg-[#0B261F]/45 text-white/85 hover:border-[#C6A66B]/60'
                    }`}
                  >
                    <span>{a.nama_santri}</span>
                  </button>
                );
              })}
            {pendingRequests.length > 0 && (
              <span className="inline-flex items-center gap-1 rounded-lg border border-[#C6A66B]/35 bg-[#0B261F]/50 px-2 py-1 text-[10px] font-semibold text-[#C6A66B]">
                <Clock className="h-3 w-3" />
                {pendingRequests.length} pengajuan menunggu
              </span>
            )}
          </div>
        )}

        <div className="mt-3 grid grid-cols-3 gap-2 border-t border-white/20 pt-3">
          <button
            type="button"
            onClick={() => onNavigate('wali-tunggakan')}
            className="min-w-0 rounded-xl p-1.5 text-left transition-colors hover:bg-white/10 cursor-pointer"
          >
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#C6A66B]">
              Tagihan Aktif
            </p>
            <p className="mt-0.5 truncate text-xs font-bold text-white tabular-nums sm:text-sm">
              <CountUpNumber value={totalTunggakan} format="rupiah" />
            </p>
            <p className="truncate text-[10px] text-white/75">
              {totalTunggakan === 0
                ? 'Lunas'
                : adaLewatBatas
                  ? `${tunggakanBelumLunas.length} jatuh tempo`
                  : `${tunggakanBelumLunas.length} tagihan`}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('wali-tabungan')}
            className="min-w-0 border-l border-white/20 pl-2.5 text-left transition-colors hover:bg-white/10 cursor-pointer sm:pl-4"
          >
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#C6A66B]">
              Tabungan
            </p>
            <p className="mt-0.5 truncate text-xs font-bold text-white tabular-nums sm:text-sm">
              <CountUpNumber
                value={Number(santri.saldo_tabungan)}
                format="rupiah"
              />
            </p>
            <p className="truncate text-[10px] text-white/75">
              Uang saku putra
            </p>
          </button>

          <div className="min-w-0 border-l border-white/20 pl-2.5 sm:pl-4">
            <div className="flex items-center justify-between gap-1">
              <p className="truncate text-[10px] font-bold uppercase tracking-wider text-[#C6A66B]">
                Pelunasan
              </p>
              <span className="text-[11px] font-bold text-white tabular-nums">
                {progress.paidPercent}%
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-black/30">
              <motion.div
                initial={
                  shouldReduceMotion
                    ? { width: `${progress.paidPercent}%` }
                    : { width: '0%' }
                }
                animate={{ width: `${progress.paidPercent}%` }}
                transition={
                  shouldReduceMotion
                    ? { duration: 0 }
                    : { duration: 0.85, ease: [0.22, 1, 0.36, 1] }
                }
                className="h-full bg-gradient-to-r from-[#C6A66B] to-[#FFFDF8]"
              />
            </div>
            <p className="mt-1 truncate text-[10px] text-white/75 tabular-nums">
              {progress.settledCount}/{progress.totalBillsCount} tagihan
            </p>
          </div>
        </div>
      </section>

      {/* MENU UTAMA WALI SANTRI BERBENTUK IKON */}
      <DashboardIconNav
        eyebrow="Menu Layanan Wali Santri"
        title="Navigasi Cepat Portal Orang Tua"
        description="Klik ikon layanan untuk memantau administrasi putra Anda"
        items={
          [
            {
              id: 'ringkasan-anak',
              label: 'Ringkasan Anak',
              icon: UserCheck,
              onClick: () => setProfilOpen(true),
            },
            {
              id: 'tagihan-anak',
              label: 'Tagihan Anak',
              icon: FileSpreadsheet,
              tone: 'gold',
              onClick: () => onNavigate('wali-tunggakan'),
            },
            {
              id: 'riwayat-pembayaran',
              label: 'Riwayat Pembayaran',
              icon: ReceiptText,
              tone: 'gold',
              onClick: () => setAllPembayaranOpen(true),
            },
            {
              id: 'tabungan-anak',
              label: 'Tabungan Anak',
              icon: Wallet,
              tone: 'gold',
              onClick: () => onNavigate('wali-tabungan'),
            },
            {
              id: 'pengumuman-pondok',
              label: 'Pengumuman Pondok',
              icon: Megaphone,
              onClick: () => {
                setSelectedPengumuman(null);
                setPengumumanModalOpen(true);
              },
            },
            {
              id: 'profil-saya',
              label: 'Profil Saya',
              icon: User,
              onClick: () => onNavigate('wali-profil'),
            },
            {
              id: 'bantuan',
              label: 'Bantuan',
              icon: HelpCircle,
              onClick: () => setHubungiAdminOpen(true),
            },
          ] satisfies DashboardIconNavItem[]
        }
        columnsClassName="grid-cols-4 sm:grid-cols-7"
        ariaLabel="Navigasi menu utama wali santri"
      />

      {/* 2. ASYMMETRIC BUKU TAGIHAN & LAYANAN WALI (7 / 5 SPLIT) */}
      <section
        aria-label="Buku tagihan, kuitansi, tabungan, dan informasi pondok"
        className="bento-ledger"
      >
        {/* Left 7 Cols: Rincian Tagihan Berjalan + Kuitansi Pembayaran */}
        <div className="bento-cell col-span-12 flex flex-col lg:col-span-7">
          {/* Tagihan Aktif Putra */}
          <CardHeader className="border-b border-border/70">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#762F3B] dark:text-[#E89AA6]">
                Kewajiban Administrasi
              </p>
              <CardTitle className="mt-0.5">
                Tagihan Berjalan &amp; Jatuh Tempo
              </CardTitle>
              <CardDescription className="mt-0.5">
                Daftar tagihan aktif beserta akses pembayaran &amp; rekening
                transfer Bank BSI
              </CardDescription>
            </div>
            <CardAction>
              <Button
                variant="outline"
                size="sm"
                onClick={() => onNavigate('wali-tunggakan')}
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>Rincian Penuh</span>
              </Button>
            </CardAction>
          </CardHeader>

          <div className="border-b border-border/70">
            {tunggakanBelumLunas.length === 0 ? (
              <div className="flex items-center gap-2.5 bg-[#194B3C]/8 px-5 py-6 text-xs text-[#123D32] dark:bg-[#194B3C]/30 dark:text-[#98E2C6]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span className="font-semibold">
                  Alhamdulillah, tidak ada tunggakan aktif yang belum dilunasi
                  untuk {santri.nama_santri}.
                </span>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Jenis Tagihan</TableHead>
                    <TableHead>Jatuh Tempo</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Sisa</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tunggakanBelumLunas.slice(0, 4).map((t) => {
                    const overdue = isPastDueDate(t);
                    return (
                      <TableRow
                        key={t.id}
                        onClick={() => onNavigate('wali-tunggakan')}
                        className="cursor-pointer"
                      >
                        <TableCell className="font-bold text-foreground">
                          {t.jenis_tagihan}
                        </TableCell>
                        <TableCell className="text-muted-foreground tabular-nums">
                          {t.batas_pembayaran
                            ? formatTanggalIndonesia(t.batas_pembayaran)
                            : '—'}
                        </TableCell>
                        <TableCell>
                          <Badge variant={overdue ? 'destructive' : 'gold'}>
                            {overdue ? 'Jatuh Tempo' : 'Belum Lunas'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-bold text-[#762F3B] tabular-nums dark:text-[#E89AA6]">
                          {formatRupiah(Number(t.sisa_nominal))}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </div>

          {/* Riwayat Pembayaran & Kuitansi */}
          <CardHeader className="border-b border-border/70">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8C6D32] dark:text-[#C6A66B]">
                Arsip Kuitansi
              </p>
              <CardTitle className="mt-0.5">
                Riwayat Pembayaran Terbaru
              </CardTitle>
            </div>
            <CardAction>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setAllPembayaranOpen(true)}
              >
                <ReceiptText className="h-3.5 w-3.5" />
                <span>Semua ({allPembayaranAnak.length})</span>
              </Button>
            </CardAction>
          </CardHeader>

          <div className="flex-1 divide-y divide-border/70">
            {allPembayaranAnak.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-muted-foreground">
                Belum ada catatan pembayaran untuk santri ini.
              </p>
            ) : (
              allPembayaranAnak.slice(0, 4).map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-[#F2ECE0]/60 dark:hover:bg-[#194B3C]/40"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-xs font-bold text-foreground sm:text-sm">
                        {p.jenis_pembayaran}
                      </p>
                      <Badge
                        variant={
                          p.status_verifikasi === 'sah'
                            ? 'emerald'
                            : p.status_verifikasi === 'menunggu_verifikasi'
                              ? 'gold'
                              : 'destructive'
                        }
                      >
                        {getStatusVerifikasiLabel(p.status_verifikasi)}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                      {formatTanggalIndonesia(p.tanggal_bayar)} ·{' '}
                      {p.metode_pembayaran} · {p.nomor_kuitansi}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    <span className="text-xs font-bold text-primary tabular-nums sm:text-sm">
                      {formatRupiah(Number(p.nominal))}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setSelectedPembayaran(p)}
                      className="h-7 px-2.5 text-[11px]"
                    >
                      {p.status_verifikasi === 'sah' ? 'Kuitansi' : 'Rincian'}
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right 5 Cols: Buku Tabungan + Pengumuman + Profil Pondok */}
        <div className="bento-cell col-span-12 flex flex-col divide-y divide-border/70 lg:col-span-5">
          {/* Block 1: Tabungan Uang Saku */}
          <div className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#8C6D32] dark:text-[#C6A66B]">
                  Uang Saku Santri
                </p>
                <h3 className="mt-0.5 text-base font-bold text-foreground">
                  Buku Tabungan Putra
                </h3>
              </div>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#C6A66B]/30 bg-[#C6A66B]/15 text-[#8C6D32] dark:text-[#C6A66B]">
                <Wallet className="h-4 w-4" />
              </span>
            </div>

            <div className="institutional-inset mt-3 rounded-2xl p-4">
              <p className="text-[11px] text-muted-foreground">
                Saldo Terkini
              </p>
              <p className="mt-0.5 text-2xl font-bold text-primary tabular-nums">
                {formatRupiah(Number(santri.saldo_tabungan))}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {santri.terakhir_tabungan
                  ? `Mutasi terakhir ${formatTanggalIndonesia(santri.terakhir_tabungan)}`
                  : 'Belum ada transaksi tabungan tercatat.'}
              </p>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                size="sm"
                onClick={() => onNavigate('wali-tabungan')}
                className="flex-1"
              >
                Buka Mutasi Tabungan
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  navigateWithIntent('wali-tabungan', {
                    waliTabunganFocus: true,
                  })
                }
              >
                Riwayat
              </Button>
            </div>
          </div>

          {/* Block 2: Pengumuman Resmi Pesantren */}
          <div className="p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Megaphone className="h-4 w-4 text-[#8C6D32] dark:text-[#C6A66B]" />
                <h3 className="text-sm font-bold text-foreground">
                  Pengumuman Pondok
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedPengumuman(null);
                  setPengumumanModalOpen(true);
                }}
                className="text-xs font-bold text-primary hover:underline"
              >
                Semua ({pengumumanList.length})
              </button>
            </div>

            <div className="institutional-inset mt-3 divide-y divide-border/70 overflow-hidden rounded-2xl">
              {pengumumanList.length === 0 ? (
                <p className="px-4 py-6 text-center text-xs text-muted-foreground">
                  Belum ada pengumuman aktif saat ini.
                </p>
              ) : (
                pengumumanList.slice(0, 3).map((ann) => (
                  <button
                    key={ann.id}
                    type="button"
                    onClick={() => {
                      setSelectedPengumuman(ann);
                      setPengumumanModalOpen(true);
                    }}
                    className="block w-full px-3.5 py-2.5 text-left transition-colors hover:bg-[#FFFDF8]/70 dark:hover:bg-[#194B3C]/40"
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px]">
                      <span className="font-bold uppercase tracking-wider text-[#8C6D32] dark:text-[#C6A66B]">
                        {ann.kategori}
                      </span>
                      <span className="tabular-nums text-muted-foreground">
                        {formatTanggalIndonesia(ann.tanggal)}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs font-bold text-foreground">
                      {ann.judul}
                    </p>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Block 3: Hubungi TU & Profil Lembaga */}
          <div className="flex flex-1 flex-col justify-between gap-3 p-5">
            <div className="grid grid-cols-12 items-stretch gap-3">
              <div className="col-span-5 overflow-hidden rounded-xl border border-[#E5DCCB] bg-[#F2ECE0] p-0.5 dark:border-[#C6A66B]/20 dark:bg-[#0B261F]">
                <PondokPhoto
                  src={PONDOK_MEDIA.kegiatanPanggung.src}
                  alt={PONDOK_MEDIA.kegiatanPanggung.alt}
                  className="h-24 w-full rounded-lg"
                  imgClassName="h-full w-full rounded-lg object-cover object-[76%_24%]"
                />
              </div>
              <div className="col-span-7 flex flex-col justify-between">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#8C6D32] dark:text-[#C6A66B]">
                    Layanan Wali Santri
                  </p>
                  <p className="mt-0.5 text-xs font-bold text-foreground">
                    Kantor Tata Usaha Putra
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    Sabtu – Kamis · 08.00 – 15.30 WIB
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setHubungiAdminOpen(true)}
              >
                <MessageCircle className="h-3.5 w-3.5 text-primary" />
                <span>Hubungi Admin</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setInfoPesantrenOpen(true)}
              >
                <Building2 className="h-3.5 w-3.5 text-[#8C6D32] dark:text-[#C6A66B]" />
                <span>Info Pesantren</span>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* 3. CLEAN FOOTER QUICK ACTION RIBBON */}
      <section
        aria-label="Pintasan layanan wali santri"
        className="luxury-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-3.5"
      >
        <span className="text-xs font-bold text-foreground">
          Akses Cepat Portal Wali:
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setProfilOpen(true)}
          >
            <User className="h-3.5 w-3.5" />
            <span>Profil Putra</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onNavigate('wali-tunggakan')}
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Tagihan &amp; Transfer BSI</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onNavigate('wali-tabungan')}
          >
            <Wallet className="h-3.5 w-3.5" />
            <span>Tabungan</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onNavigate('wali-tentang-pondok')}
          >
            <BookOpen className="h-3.5 w-3.5 text-[#8C6D32] dark:text-[#C6A66B]" />
            <span>Tentang Pondok</span>
          </Button>
        </div>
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
          <div className="institutional-inset flex items-center gap-3.5 rounded-2xl p-3.5">
            <UserAvatar
              name={santri.nama_santri}
              src={santri.foto_santri}
              seed={santri.nomor_induk}
              size="lg"
              alt={`Foto santri ${santri.nama_santri}`}
            />
            <div className="min-w-0">
              <p className="text-sm font-bold text-foreground">
                {santri.nama_santri}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                <span className="font-bold tabular-nums text-primary">
                  {santri.nomor_induk}
                </span>{' '}
                · Kelas {santri.kelas}
              </p>
              <p className="mt-0.5 text-[11px] font-bold capitalize text-primary">
                Status: {santri.status_aktif}
              </p>
            </div>
          </div>

          <dl className="divide-y divide-border text-xs">
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-muted-foreground">Nama Santri</dt>
              <dd className="text-right font-bold text-foreground">
                {santri.nama_santri}
              </dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-muted-foreground">Nomor Induk</dt>
              <dd className="text-right font-bold tabular-nums text-primary">
                {santri.nomor_induk}
              </dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-muted-foreground">Kelas</dt>
              <dd className="text-right font-bold text-foreground">
                {santri.kelas}
              </dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-muted-foreground">Status Santri</dt>
              <dd className="text-right font-bold capitalize text-primary">
                {santri.status_aktif}
              </dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-muted-foreground">Wali Penanggung Jawab</dt>
              <dd className="text-right font-bold text-foreground">
                {santri.nama_wali}
              </dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-muted-foreground">No. WhatsApp Terdaftar</dt>
              <dd className="text-right tabular-nums text-foreground">
                {santri.no_wa_wali || '-'}
              </dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-muted-foreground">Saldo Tabungan</dt>
              <dd className="text-right font-bold text-primary tabular-nums">
                {formatRupiah(Number(santri.saldo_tabungan))}
              </dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-muted-foreground">
                Transaksi Tabungan Terakhir
              </dt>
              <dd className="text-right tabular-nums text-foreground">
                {santri.terakhir_tabungan
                  ? formatTanggalIndonesia(santri.terakhir_tabungan)
                  : 'Belum ada mutasi'}
              </dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-muted-foreground">Sisa Tunggakan Aktif</dt>
              <dd className="text-right font-bold text-[#762F3B] dark:text-[#E89AA6] tabular-nums">
                {formatRupiah(totalTunggakan)}
              </dd>
            </div>
          </dl>

          <p className="border border-border bg-background px-3.5 py-2.5 text-[11px] leading-relaxed text-muted-foreground">
            Data profil santri dikelola oleh Staf Administrasi Pesantren. Hubungi
            kantor administrasi apabila terdapat pembaruan kelas atau data wali.
          </p>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setProfilOpen(false);
                onNavigate('wali-tunggakan');
              }}
            >
              Cek Tagihan Anak
            </Button>
            <Button size="sm" onClick={() => setProfilOpen(false)}>
              Tutup
            </Button>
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
            <p className="py-6 text-center text-xs text-muted-foreground">
              Belum ada catatan pembayaran sah untuk santri ini.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {allPembayaranAnak.map((p) => (
                <li
                  key={p.id}
                  className="flex flex-col gap-2 py-3 text-xs sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="font-bold text-foreground">
                        {p.jenis_pembayaran}
                      </p>
                      <Badge
                        variant={
                          p.status_verifikasi === 'sah'
                            ? 'emerald'
                            : p.status_verifikasi === 'menunggu_verifikasi'
                              ? 'gold'
                              : 'destructive'
                        }
                      >
                        {getStatusVerifikasiLabel(p.status_verifikasi)}
                      </Badge>
                    </div>
                    <p className="mt-0.5 break-words text-muted-foreground">
                      {p.metode_pembayaran} ·{' '}
                      {formatTanggalIndonesia(p.tanggal_bayar)} ·{' '}
                      <span className="font-semibold tabular-nums">
                        {p.nomor_kuitansi}
                      </span>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center justify-between gap-2.5 sm:justify-end">
                    <span className="font-bold text-primary tabular-nums">
                      {formatRupiah(Number(p.nominal))}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setAllPembayaranOpen(false);
                        setSelectedPembayaran(p);
                      }}
                      className="h-7 px-2.5 text-[11px]"
                    >
                      {p.status_verifikasi === 'sah' ? 'Kuitansi' : 'Rincian'}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="flex justify-end border-t border-border pt-4">
            <Button size="sm" onClick={() => setAllPembayaranOpen(false)}>
              Tutup
            </Button>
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
            ? `No. Referensi ${selectedPembayaran.nomor_kuitansi}`
            : undefined
        }
        variant="modal"
      >
        {selectedPembayaran && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#C6A66B]/30 bg-gradient-to-br from-[#123D32] to-[#0B261F] p-4 text-white shadow-md">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[#C6A66B]">
                  Nominal Pembayaran
                </p>
                <span className="rounded-lg bg-white/15 px-2 py-0.5 text-[11px] font-bold">
                  {getStatusVerifikasiLabel(selectedPembayaran.status_verifikasi)}
                </span>
              </div>
              <p className="mt-1 text-2xl font-bold text-white tabular-nums">
                {formatRupiah(Number(selectedPembayaran.nominal))}
              </p>
            </div>

            {selectedPembayaran.status_verifikasi === 'menunggu_verifikasi' && (
              <p className="rounded-xl border border-[#C6A66B]/45 bg-[#C6A66B]/12 px-3 py-2 text-xs text-foreground">
                Pembayaran ini sedang menunggu verifikasi Admin pondok. Sisa
                tagihan akan otomatis berkurang setelah disetujui.
              </p>
            )}

            {selectedPembayaran.status_verifikasi === 'ditolak' && (
              <p className="rounded-xl border border-[#762F3B]/45 bg-[#762F3B]/10 px-3 py-2 text-xs text-[#762F3B] dark:text-[#E89AA6]">
                <strong>Ditolak Admin:</strong>{' '}
                {selectedPembayaran.alasan_penolakan ||
                  'Nominal tidak dihitung sebagai pembayaran sah.'}
              </p>
            )}

            <dl className="divide-y divide-border/70 text-xs">
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-muted-foreground">Santri</dt>
                <dd className="font-bold text-foreground">
                  {selectedPembayaran.nama_santri} (
                  {selectedPembayaran.nomor_induk})
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-muted-foreground">Jenis Pembayaran</dt>
                <dd className="font-bold text-foreground">
                  {selectedPembayaran.jenis_pembayaran}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-muted-foreground">Metode</dt>
                <dd className="text-foreground">
                  {selectedPembayaran.metode_pembayaran}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-muted-foreground">Tanggal Bayar</dt>
                <dd className="tabular-nums text-foreground">
                  {formatTanggalIndonesia(selectedPembayaran.tanggal_bayar)}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-muted-foreground">Status Verifikasi</dt>
                <dd className="font-bold text-foreground">
                  {getStatusVerifikasiLabel(selectedPembayaran.status_verifikasi)}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-muted-foreground">Petugas Administrasi</dt>
                <dd className="text-foreground">
                  {selectedPembayaran.nama_petugas ?? 'Pengajuan Wali Santri'}
                </dd>
              </div>
            </dl>

            <div className="flex items-center justify-between gap-2 border-t border-border/70 pt-4">
              {selectedPembayaran.status_verifikasi === 'sah' ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => window.print()}
                >
                  <Printer className="h-3.5 w-3.5 text-[#C6A66B]" />
                  <span>Cetak Kuitansi</span>
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSelectedPembayaran(null);
                    onNavigate('wali-tunggakan');
                  }}
                >
                  <span>Kelola Tagihan</span>
                </Button>
              )}
              <Button size="sm" onClick={() => setSelectedPembayaran(null)}>
                Tutup
              </Button>
            </div>
          </div>
        )}
      </ModalDrawer>

      {/* Modal Daftar & Detail Pengumuman Pesantren */}
      {pengumumanModalNode}

      {/* Modal Informasi Pesantren */}
      <ModalDrawer
        open={infoPesantrenOpen}
        onClose={() => setInfoPesantrenOpen(false)}
        title="Informasi Pondok Pesantren"
        subtitle="Pondok Pesantren Ulumul Qur'an Putra"
        variant="modal"
      >
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-stretch">
            <div className="aspect-[3/4] max-h-48 overflow-hidden rounded-2xl border border-[#E5DCCB] bg-[#F2ECE0] p-0.5 dark:border-[#C6A66B]/20 dark:bg-[#0B261F] sm:col-span-4 sm:max-h-none">
              <PondokPhoto
                src={PONDOK_MEDIA.pimpinanPortrait.src}
                alt={PONDOK_MEDIA.pimpinanPortrait.alt}
                className="h-full w-full rounded-xl"
                imgClassName="h-full w-full rounded-xl object-cover object-[center_14%]"
              />
            </div>

            <div className="institutional-inset flex flex-col justify-between gap-3 rounded-2xl p-4 sm:col-span-8">
              <div className="flex items-start gap-3">
                <SipondokLogo size="md" />
                <div className="min-w-0 space-y-1">
                  <p className="flex items-center gap-1.5 font-bold text-primary">
                    <MapPin className="h-4 w-4 shrink-0" />
                    <span>Kantor Tata Usaha &amp; Administrasi Santri</span>
                  </p>
                  <p className="leading-relaxed text-muted-foreground">
                    Kompleks Pondok Pesantren Ulumul Qur&apos;an Putra — Layanan
                    pembayaran tunai, setoran/penarikan tabungan santri, dan
                    verifikasi administrasi.
                  </p>
                </div>
              </div>

              <div className="relative h-24 overflow-hidden rounded-xl border border-[#C6A66B]/30">
                <PondokPhoto
                  src={PONDOK_MEDIA.lingkunganPondok.src}
                  alt={PONDOK_MEDIA.lingkunganPondok.alt}
                  className="h-full w-full"
                  imgClassName="h-full w-full object-cover object-center"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B261F]/90 via-transparent to-transparent"
                />
                <p className="absolute bottom-2 left-2.5 right-2.5 text-[11px] font-bold text-white">
                  Lingkungan Asrama Putra · Suasana Siang &amp; Malam
                </p>
              </div>
            </div>
          </div>

          <dl className="divide-y divide-border/70">
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="flex items-center gap-1.5 text-muted-foreground">
                <Clock className="h-3.5 w-3.5 text-[#C6A66B]" />
                <span>Jam Layanan Kantor</span>
              </dt>
              <dd className="text-right font-bold text-foreground">
                Sabtu – Kamis · 08.00 – 15.30 WIB
              </dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-muted-foreground">Pembayaran Transfer</dt>
              <dd className="text-right font-bold text-primary">
                Transfer &amp; Virtual Account Bank Syariah Indonesia (BSI)
              </dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-muted-foreground">Kunjungan Wali Santri</dt>
              <dd className="text-right font-bold text-foreground">
                Ahad · 09.00 – 16.00 WIB
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-4">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setInfoPesantrenOpen(false);
                onNavigate('wali-tentang-pondok');
              }}
            >
              <BookOpen className="h-3.5 w-3.5 text-[#C6A66B]" />
              <span>Buka Halaman Tentang Pondok</span>
            </Button>
            <Button size="sm" onClick={() => setInfoPesantrenOpen(false)}>
              Tutup
            </Button>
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
          <div className="institutional-inset space-y-1.5 rounded-2xl p-4">
            <p className="text-muted-foreground">
              WhatsApp Resmi Tata Usaha Putra
            </p>
            <p className="text-lg font-bold text-primary tabular-nums">
              {ADMIN_WA_DISPLAY}
            </p>
            <p className="text-muted-foreground">
              Aktif pada hari kerja Sabtu – Kamis pukul 08.00 – 15.30 WIB.
            </p>
          </div>

          <div className="institutional-inset rounded-2xl p-3.5">
            <p className="font-bold text-foreground">
              Format Pesan Konfirmasi Siap Kirim:
            </p>
            <p className="mt-1.5 rounded-xl border border-[#E5DCCB] bg-[#FFFDF8] p-2.5 leading-relaxed text-foreground dark:border-[#C6A66B]/20 dark:bg-[#0B261F]">
              {waTemplate}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-4">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void navigator.clipboard?.writeText(waTemplate);
                showToast({
                  variant: 'success',
                  title: 'Pesan Disalin',
                  message:
                    'Template pesan konfirmasi siap ditempel di WhatsApp.',
                });
              }}
            >
              <Copy className="h-3.5 w-3.5 text-[#C6A66B]" />
              <span>Salin Pesan</span>
            </Button>

            <a
              href={`https://wa.me/${ADMIN_WA_INTL}?text=${encodeURIComponent(waTemplate)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="luxury-btn-emerald inline-flex h-8 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold"
            >
              <MessageCircle className="h-3.5 w-3.5 text-[#C6A66B]" />
              <span>Chat WhatsApp Admin</span>
            </a>
          </div>
        </div>
      </ModalDrawer>

      {/* Modal Tautkan Santri Tambahan */}
      <ModalDrawer
        open={linkModalOpen}
        onClose={() => setLinkModalOpen(false)}
        title="Hubungkan Data Santri Lain"
        subtitle="Masukkan Nomor Induk Santri dan Kode Verifikasi Pondok untuk menambahkan putra Anda lainnya."
        variant="modal"
      >
        <form onSubmit={handleSubmitLinkSantri} className="space-y-4">
          {linkError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#762F3B]/40 bg-[#762F3B]/10 px-3 py-2 text-xs text-[#762F3B] dark:text-[#E89AA6]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{linkError}</span>
            </div>
          )}

          <div>
            <Label htmlFor="modal-link-nis" className="mb-1.5 block">
              Nomor Induk Santri (NIS)
            </Label>
            <Input
              id="modal-link-nis"
              type="text"
              required
              value={linkNis}
              onChange={(e) => setLinkNis(e.target.value)}
              placeholder="Contoh: 20261002"
              className="tabular-nums"
            />
          </div>

          <div>
            <Label htmlFor="modal-link-code" className="mb-1.5 block">
              Kode Verifikasi Pondok
            </Label>
            <Input
              id="modal-link-code"
              type="text"
              disabled={requestAdminApprovalOnly}
              value={requestAdminApprovalOnly ? '' : linkCode}
              onChange={(e) => setLinkCode(e.target.value.toUpperCase())}
              placeholder={
                requestAdminApprovalOnly
                  ? 'Menunggu persetujuan Admin'
                  : 'Contoh: UQ-8A4K2M'
              }
              className="uppercase"
            />
          </div>

          <label className="flex cursor-pointer items-start gap-2 text-xs text-foreground">
            <input
              type="checkbox"
              checked={requestAdminApprovalOnly}
              onChange={(e) => setRequestAdminApprovalOnly(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-[#C6A66B] text-primary"
            />
            <span>Belum punya kode — ajukan persetujuan Admin</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setLinkModalOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit" size="sm" disabled={submittingLink}>
              {submittingLink ? 'Memproses...' : 'Kirim Permintaan'}
            </Button>
          </div>
        </form>
      </ModalDrawer>
    </div>
  );
}
