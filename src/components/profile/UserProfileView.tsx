import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Mail,
  Moon,
  Phone,
  ShieldCheck,
  Sun,
  User as UserIcon,
  Users,
} from 'lucide-react';
import { useSipondokData } from '../../context/SipondokDataContext';
import type { WaliAnakSummary } from '../../types/sipondok';
import {
  formatTanggalIndonesia,
  isValidWhatsAppContact,
} from '../../utils/sipondokLogic';
import { PhotoPickerField } from '../ui/PhotoPickerField';
import { SipondokLogo } from '../ui/SipondokLogo';
import { useToast } from '../ui/ToastProvider';
import { UserAvatar } from '../ui/UserAvatar';

type ProfileTab = 'pribadi' | 'akun';

export function UserProfileView() {
  const {
    user,
    darkMode,
    toggleDarkMode,
    routeIntent,
    clearRouteIntent,
    setActiveRoute,
    updateCurrentUserProfile,
    updateCurrentUserPassword,
    getWaliAnak,
  } = useSipondokData();
  const { showToast } = useToast();

  const [tab, setTab] = useState<ProfileTab>(
    routeIntent?.profileTab ?? 'pribadi'
  );

  // Form Informasi Pribadi
  const [namaLengkap, setNamaLengkap] = useState(user?.nama_lengkap ?? '');
  const [noWa, setNoWa] = useState(user?.no_wa ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [jabatan, setJabatan] = useState(
    user?.jabatan ??
      (user?.role === 'admin' ? 'Staf Administrasi Pondok' : 'Wali Santri')
  );
  const [stagedPhoto, setStagedPhoto] = useState<string | null | undefined>(
    undefined
  );
  const [stagedFile, setStagedFile] = useState<File | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState('');

  // Tab Pengaturan Akun (Keamanan & Sandi)
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');

  // Ringkasan Putra Terhubung khusus Wali Santri (read-only)
  const [anakList, setAnakList] = useState<WaliAnakSummary[]>([]);

  useEffect(() => {
    if (routeIntent?.profileTab) {
      setTab(routeIntent.profileTab);
      clearRouteIntent();
    }
  }, [routeIntent, clearRouteIntent]);

  useEffect(() => {
    if (!user) return;
    setNamaLengkap(user.nama_lengkap);
    setNoWa(user.no_wa ?? '');
    setEmail(user.email ?? '');
    setJabatan(
      user.jabatan ??
        (user.role === 'admin' ? 'Staf Administrasi Pondok' : 'Wali Santri')
    );
    setStagedPhoto(undefined);
    setStagedFile(null);
    setProfileError('');
  }, [user]);

  useEffect(() => {
    if (!user || user.role !== 'wali_santri') {
      setAnakList([]);
      return;
    }
    let active = true;
    void getWaliAnak()
      .then((rows) => {
        if (active) setAnakList(rows);
      })
      .catch(() => {
        if (active) setAnakList([]);
      });
    return () => {
      active = false;
    };
  }, [user, getWaliAnak]);

  if (!user) return null;

  const isAdmin = user.role === 'admin';
  const roleLabel = isAdmin ? 'Staf Administrasi (Admin)' : 'Wali Santri';
  const activePhoto =
    stagedPhoto !== undefined ? stagedPhoto : user.foto_profil ?? null;
  const hasUnsavedPhotoChange = stagedPhoto !== undefined;
  const hasUnsavedTextChange =
    namaLengkap.trim() !== user.nama_lengkap ||
    noWa.trim() !== (user.no_wa ?? '') ||
    email.trim() !== (user.email ?? '') ||
    (isAdmin &&
      jabatan.trim() !== (user.jabatan ?? 'Staf Administrasi Pondok'));
  const hasAnyUnsaved = hasUnsavedPhotoChange || hasUnsavedTextChange;
  const waLooksValid = !noWa.trim() || isValidWhatsAppContact(noWa.trim());

  const createdAtDisplay = user.created_at
    ? formatTanggalIndonesia(user.created_at.slice(0, 10))
    : 'Terdaftar pada sistem';

  function handleResetForm() {
    if (!user) return;
    setNamaLengkap(user.nama_lengkap);
    setNoWa(user.no_wa ?? '');
    setEmail(user.email ?? '');
    setJabatan(
      user.jabatan ??
        (user.role === 'admin' ? 'Staf Administrasi Pondok' : 'Wali Santri')
    );
    setStagedPhoto(undefined);
    setStagedFile(null);
    setProfileError('');
    showToast({
      variant: 'info',
      title: 'Perubahan Dibatalkan',
      message: 'Isian formulir dan pratinjau foto dikembalikan ke kondisi sebelumnya.',
    });
  }

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setProfileError('');
    if (!namaLengkap.trim()) {
      setProfileError('Nama lengkap wajib diisi.');
      return;
    }
    if (noWa.trim() && !isValidWhatsAppContact(noWa.trim())) {
      setProfileError(
        'Nomor WhatsApp harus berupa angka valid minimal 9–15 digit (contoh: 081234567890).'
      );
      return;
    }

    setSavingProfile(true);
    try {
      const photoUpdated = stagedPhoto !== undefined;
      const result = await updateCurrentUserProfile({
        nama_lengkap: namaLengkap,
        no_wa: noWa.trim() || null,
        email: email.trim() || null,
        jabatan: isAdmin ? jabatan.trim() || null : undefined,
        foto_profil: photoUpdated ? stagedPhoto : undefined,
        fotoFile: stagedFile,
      });

      setStagedPhoto(undefined);
      setStagedFile(null);
      showToast({
        variant: 'success',
        title: 'Profil Tersimpan',
        message: photoUpdated
          ? stagedPhoto === null
            ? `Foto profil ${result.user.nama_lengkap} dihapus dan kembali ke avatar default.`
            : `Profil dan foto baru ${result.user.nama_lengkap} berhasil disimpan ke Supabase.`
          : `Perubahan profil ${result.user.nama_lengkap} berhasil disimpan ke Supabase.`,
      });
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : 'Gagal memperbarui profil.'
      );
    } finally {
      setSavingProfile(false);
    }
  }

  async function handlePasswordSubmit(e: FormEvent) {
    e.preventDefault();
    setPasswordError('');
    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordError('Lengkapi kata sandi saat ini, sandi baru, dan konfirmasi.');
      return;
    }
    if (newPassword.length < 6) {
      setPasswordError('Kata sandi baru minimal 6 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }

    setSavingPassword(true);
    try {
      await updateCurrentUserPassword({
        currentPassword,
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast({
        variant: 'success',
        title: 'Kata Sandi Diperbarui',
        message: 'Kata sandi akun berhasil diperbarui di Supabase Auth.',
      });
    } catch (err) {
      setPasswordError(
        err instanceof Error ? err.message : 'Gagal memperbarui kata sandi.'
      );
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl min-w-0 space-y-5 sm:space-y-6">
      {/* Navigasi Kembali Ringkas */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() =>
            setActiveRoute(isAdmin ? 'dashboard' : 'wali-dashboard')
          }
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>
            {isAdmin ? 'Kembali ke Dashboard' : 'Kembali ke Beranda Wali'}
          </span>
        </button>

        {/* Tab Switcher Informasi Pribadi / Pengaturan Akun */}
        <div
          role="tablist"
          aria-label="Bagian profil pengguna"
          className="grid grid-cols-2 sm:inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 w-full sm:w-auto dark:bg-slate-800"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'pribadi'}
            onClick={() => setTab('pribadi')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'pribadi'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <UserIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Informasi Pribadi</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'akun'}
            onClick={() => setTab('akun')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'akun'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Pengaturan Akun</span>
          </button>
        </div>
      </div>

      {/* Profile Header Card */}
      <section
        aria-label="Header profil pengguna"
        className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="h-20 sm:h-24 bg-gradient-to-r from-emerald-900 via-emerald-800 to-[#7f1d1d] relative">
          <div
            aria-hidden="true"
            className="absolute inset-0 opacity-25"
            style={{
              backgroundImage:
                'radial-gradient(circle at 18% 50%, rgba(16,185,129,0.35) 0%, transparent 45%), radial-gradient(circle at 86% 35%, rgba(248,113,113,0.35) 0%, transparent 40%)',
            }}
          />
          <div className="relative z-10 flex h-full items-center justify-end px-4 sm:px-6">
            <div className="flex items-center gap-2.5 rounded-xl bg-black/20 px-2.5 py-1.5 backdrop-blur-xs border border-white/15">
              <SipondokLogo size="xs" decorative />
              <div className="hidden sm:block text-right">
                <p className="text-[11px] font-bold tracking-tight text-white leading-none">
                  SIPONDOK
                </p>
                <p className="mt-0.5 text-[10px] text-emerald-100/85 leading-none">
                  Ulumul Qur&apos;an Putra
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 px-4 pb-5 sm:px-6 sm:pb-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:gap-4 min-w-0">
              <div className="relative z-10 -mt-10 sm:-mt-12 inline-flex w-fit shrink-0 rounded-full bg-white p-1 shadow-sm dark:bg-slate-900">
                <UserAvatar
                  name={namaLengkap || user.nama_lengkap}
                  src={activePhoto}
                  seed={user.username}
                  size="xl"
                  alt={`Foto profil ${user.nama_lengkap}`}
                />
              </div>

              <div className="min-w-0 space-y-1 sm:pt-3 sm:pb-0.5">
                <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                  {isAdmin
                    ? user.jabatan || 'Staf Administrasi Pondok'
                    : 'Portal Wali Santri'}
                </p>
                <h2 className="truncate text-lg font-bold tracking-tight text-slate-900 sm:text-xl dark:text-white">
                  {user.nama_lengkap}
                </h2>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono text-slate-700 dark:text-slate-300">
                    @{user.username}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{roleLabel}</span>
                  {user.email && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{user.email}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {user.no_wa || 'Belum ada nomor WA'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 pt-3 text-xs text-slate-500 sm:border-t-0 sm:pt-0 sm:pb-1 sm:text-right dark:border-slate-800 dark:text-slate-400">
              <div>
                <p className="text-[11px] text-slate-400 dark:text-slate-500">
                  Akun Dibuat
                </p>
                <p className="font-medium text-slate-700 tabular-nums dark:text-slate-200">
                  {createdAtDisplay}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-6">
        <aside className="lg:col-span-4 min-w-0 space-y-5">
          <section
            aria-label="Foto profil dan ringkasan akun"
            className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="border-b border-slate-100 pb-3 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Foto Profil Pengguna
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Pilih foto dari galeri perangkat atau gunakan avatar default.
              </p>
            </div>

            <PhotoPickerField
              name={namaLengkap || user.nama_lengkap}
              seed={user.username}
              currentPhoto={user.foto_profil}
              stagedPhoto={stagedPhoto}
              hasUnsavedPhotoChange={hasUnsavedPhotoChange}
              onStagePhoto={(next, file) => {
                setStagedPhoto(next);
                setStagedFile(file ?? null);
                if (tab !== 'pribadi') {
                  setTab('pribadi');
                }
              }}
              entityLabel="Foto Profil"
              entityType="user"
              entityId={user.id}
            />

            <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
              <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Ringkasan Akun
              </h4>
              <dl className="mt-2.5 divide-y divide-slate-100 text-xs dark:divide-slate-800">
                <div className="flex justify-between gap-3 py-2">
                  <dt className="text-slate-500 dark:text-slate-400">
                    Username
                  </dt>
                  <dd className="font-mono font-medium text-slate-900 dark:text-slate-100">
                    @{user.username}
                  </dd>
                </div>
                <div className="flex justify-between gap-3 py-2">
                  <dt className="text-slate-500 dark:text-slate-400">Peran</dt>
                  <dd className="text-right font-medium text-emerald-700 dark:text-emerald-400">
                    {roleLabel}
                  </dd>
                </div>
                <div className="flex justify-between gap-3 py-2">
                  <dt className="text-slate-500 dark:text-slate-400">
                    Tanggal Dibuat
                  </dt>
                  <dd className="text-right tabular-nums text-slate-800 dark:text-slate-200">
                    {createdAtDisplay}
                  </dd>
                </div>
                <div className="flex justify-between gap-3 py-2">
                  <dt className="text-slate-500 dark:text-slate-400">
                    Penyimpanan
                  </dt>
                  <dd className="text-right text-emerald-700 font-medium dark:text-emerald-400">
                    Supabase Cloud
                  </dd>
                </div>
              </dl>
            </div>
          </section>

          {!isAdmin && (
            <section
              aria-label="Santri terhubung dengan akun wali"
              className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Santri Terhubung
                </h3>
                <span className="text-xs font-mono text-emerald-700 tabular-nums dark:text-emerald-400">
                  {anakList.length} Santri
                </span>
              </div>
              {anakList.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Belum ada data santri yang tertaut dengan akun ini.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {anakList.map((anak) => (
                    <li
                      key={anak.id}
                      className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0"
                    >
                      <UserAvatar
                        name={anak.nama_santri}
                        src={anak.foto_santri}
                        seed={anak.nomor_induk}
                        size="sm"
                        alt={`Foto ${anak.nama_santri}`}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {anak.nama_santri}
                        </p>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="font-mono">{anak.nomor_induk}</span> ·{' '}
                          {anak.kelas}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <button
                type="button"
                onClick={() => setActiveRoute('wali-dashboard')}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Lihat Profil Santri di Beranda</span>
              </button>
            </section>
          )}
        </aside>

        {/* Right Column */}
        <section className="lg:col-span-8 min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
          {tab === 'pribadi' ? (
            <form onSubmit={handleSaveProfile} className="space-y-5">
              <div className="border-b border-slate-100 pb-4 dark:border-slate-800">
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {isAdmin
                    ? 'Informasi Pribadi Staf Administrasi'
                    : 'Informasi Pribadi Wali Santri'}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {isAdmin
                    ? 'Perbarui nama tampilan, nomor WhatsApp layanan, email, jabatan, dan foto profil Anda.'
                    : 'Anda dapat memperbarui informasi pribadi dan foto profil untuk akun wali Anda sendiri.'}
                </p>
              </div>

              {profileError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{profileError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="profil-nama"
                    className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Nama Lengkap
                  </label>
                  <input
                    id="profil-nama"
                    type="text"
                    value={namaLengkap}
                    onChange={(e) => setNamaLengkap(e.target.value)}
                    placeholder="Masukkan nama lengkap"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="profil-wa"
                    className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Nomor WhatsApp
                  </label>
                  <div className="relative">
                    <Phone
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      id="profil-wa"
                      type="text"
                      value={noWa}
                      onChange={(e) => setNoWa(e.target.value)}
                      placeholder="081234567890"
                      className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm font-mono text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                  {!waLooksValid && (
                    <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                      Gunakan 9–15 digit angka agar valid untuk pengiriman WA.
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="profil-email"
                    className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Email Kontak (Opsional)
                  </label>
                  <div className="relative">
                    <Mail
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      id="profil-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nama@contoh.sch.id"
                      className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="profil-username"
                    className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Username Login
                  </label>
                  <input
                    id="profil-username"
                    type="text"
                    value={user.username}
                    readOnly
                    className="w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-mono text-slate-500 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400"
                  />
                  <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">
                    Username bersifat tetap sebagai identitas akun.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="profil-jabatan"
                    className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    {isAdmin ? 'Role / Jabatan' : 'Role Akun'}
                  </label>
                  {isAdmin ? (
                    <input
                      id="profil-jabatan"
                      type="text"
                      value={jabatan}
                      onChange={(e) => setJabatan(e.target.value)}
                      placeholder="Kepala Tata Usaha & Bendahara Pondok"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  ) : (
                    <input
                      id="profil-jabatan"
                      type="text"
                      value={roleLabel}
                      readOnly
                      className="w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400"
                    />
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-100 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={handleResetForm}
                  disabled={!hasAnyUnsaved || savingProfile}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 transition-colors disabled:opacity-60"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {savingProfile ? 'Menyimpan...' : 'Simpan Perubahan'}
                  </span>
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-6">
              <div className="border-b border-slate-100 pb-4 dark:border-slate-800">
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Pengaturan Akun &amp; Preferensi
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Kelola tampilan antarmuka, kata sandi Supabase Auth, dan hak akses Anda.
                </p>
              </div>

              {/* Preferensi Tema */}
              <div className="flex flex-col gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Tema Tampilan Aplikasi
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Saat ini menggunakan{' '}
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      {darkMode ? 'Mode Gelap' : 'Mode Terang'}
                    </span>
                    .
                  </p>
                </div>
                <button
                  type="button"
                  onClick={toggleDarkMode}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  {darkMode ? (
                    <>
                      <Sun
                        className="h-3.5 w-3.5 text-amber-400"
                        aria-hidden="true"
                      />
                      <span>Ganti ke Mode Terang</span>
                    </>
                  ) : (
                    <>
                      <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Ganti ke Mode Gelap</span>
                    </>
                  )}
                </button>
              </div>

              {/* Form Keamanan Kata Sandi */}
              <form
                onSubmit={handlePasswordSubmit}
                className="space-y-4 rounded-xl border border-slate-200 p-4 sm:p-5 dark:border-slate-800"
              >
                <div className="flex items-start gap-2.5">
                  <KeyRound
                    className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Perbarui Kata Sandi
                    </h4>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Kata sandi diperbarui langsung melalui layanan Supabase Auth.
                    </p>
                  </div>
                </div>

                {passwordError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
                  >
                    <AlertCircle
                      className="mt-0.5 h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{passwordError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="pw-current"
                      className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Sandi Saat Ini
                    </label>
                    <input
                      id="pw-current"
                      type="password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pw-new"
                      className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Sandi Baru
                    </label>
                    <input
                      id="pw-new"
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Min. 6 karakter"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pw-confirm"
                      className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Konfirmasi Sandi Baru
                    </label>
                    <input
                      id="pw-confirm"
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Ulangi sandi baru"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentPassword('');
                      setNewPassword('');
                      setConfirmPassword('');
                      setPasswordError('');
                    }}
                    className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={savingPassword}
                    className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 transition-colors disabled:opacity-60"
                  >
                    {savingPassword ? 'Menyimpan...' : 'Perbarui Kata Sandi'}
                  </button>
                </div>
              </form>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs dark:border-slate-800 dark:bg-slate-800/40">
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  Hak Akses &amp; Batasan Peran
                </p>
                <p className="mt-1 leading-relaxed text-slate-600 dark:text-slate-300">
                  {isAdmin
                    ? 'Akun Admin memiliki wewenang mengelola data santri, foto santri, wali santri, tagihan, pembayaran, tabungan, serta pengumuman pondok dengan proteksi Row Level Security (RLS).'
                    : 'Akun Wali Santri hanya dapat mengakses dan memperbarui profil pribadinya sendiri, serta melihat profil, tagihan, dan tabungan santri yang tertaut dengan akun ini melalui proteksi RLS PostgreSQL.'}
                </p>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
