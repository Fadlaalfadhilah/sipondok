import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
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
import { supabase } from '../../lib/supabase';
import { supabaseServerApi } from '../../services/supabaseApi';
import type { WaliAnakSummary } from '../../types/sipondok';
import {
  formatTanggalIndonesia,
  isValidSixDigitPin,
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
    accessToken,
    waliHasPin,
    markWaliPinConfigured,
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

  // Form PIN Login Wali (6 Angka)
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [showPinDigits, setShowPinDigits] = useState(false);
  const [savingPin, setSavingPin] = useState(false);
  const [pinError, setPinError] = useState('');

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

  async function handleUpdateWaliPin(e: FormEvent) {
    e.preventDefault();
    setPinError('');

    const cleanCurrent = currentPin.replace(/\D/g, '').slice(0, 6);
    const cleanNew = newPin.replace(/\D/g, '').slice(0, 6);
    const cleanConfirm = confirmNewPin.replace(/\D/g, '').slice(0, 6);

    const isChange = waliHasPin === true;
    if (isChange && !isValidSixDigitPin(cleanCurrent)) {
      setPinError('Masukkan PIN lama Anda (6 digit angka).');
      return;
    }
    if (!isValidSixDigitPin(cleanNew)) {
      setPinError('PIN baru harus terdiri dari tepat 6 digit angka.');
      return;
    }
    if (cleanNew !== cleanConfirm) {
      setPinError('Konfirmasi PIN baru tidak cocok.');
      return;
    }

    setSavingPin(true);
    try {
      let token = accessToken;
      if (!token && supabase) {
        token = (await supabase.auth.getSession()).data.session?.access_token ?? null;
      }
      if (!token) {
        throw new Error('Sesi akun tidak ditemukan. Silakan masuk ulang.');
      }

      await supabaseServerApi.setWaliPin(token, {
        pin: cleanNew,
        confirmPin: cleanConfirm,
        currentPin: isChange ? cleanCurrent : undefined,
        mode: isChange ? 'change' : 'initial',
      });

      markWaliPinConfigured();
      setCurrentPin('');
      setNewPin('');
      setConfirmNewPin('');
      showToast({
        variant: 'success',
        title: 'PIN Login Diperbarui',
        message: 'PIN 6 angka baru siap dipakai untuk login wali berikutnya.',
      });
    } catch (err) {
      setPinError(
        err instanceof Error ? err.message : 'Gagal memperbarui PIN login.'
      );
    } finally {
      setSavingPin(false);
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
          className="luxury-btn-outline inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold"
        >
          <ArrowLeft className="h-4 w-4 text-[#C6A66B]" aria-hidden="true" />
          <span>
            {isAdmin ? 'Kembali ke Dashboard' : 'Kembali ke Beranda Wali'}
          </span>
        </button>

        {/* Tab Switcher Informasi Pribadi / Pengaturan Akun */}
        <div
          role="tablist"
          aria-label="Bagian profil pengguna"
          className="grid grid-cols-2 sm:inline-flex items-center gap-1 rounded-xl border border-[#E5DCCB] bg-[#F2ECE0] p-1 w-full sm:w-auto dark:border-[#C6A66B]/20 dark:bg-[#0B261F]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'pribadi'}
            onClick={() => setTab('pribadi')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
              tab === 'pribadi'
                ? 'bg-[#123D32] text-[#FFFDF8] shadow-xs dark:bg-[#194B3C] dark:text-[#C6A66B]'
                : 'text-[#5A5C52] hover:text-[#123D32] dark:text-[#C9C2B0] dark:hover:text-[#F8F5ED]'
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
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
              tab === 'akun'
                ? 'bg-[#123D32] text-[#FFFDF8] shadow-xs dark:bg-[#194B3C] dark:text-[#C6A66B]'
                : 'text-[#5A5C52] hover:text-[#123D32] dark:text-[#C9C2B0] dark:hover:text-[#F8F5ED]'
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
        className="luxury-card min-w-0 overflow-hidden rounded-2xl"
      >
        <div className="relative h-24 sm:h-28 bg-[#123D32] border-b border-[#C6A66B]/30">
          <div
            aria-hidden="true"
            className="absolute inset-0 opacity-20"
            style={{
              backgroundImage:
                'radial-gradient(circle at 14% 55%, rgba(198,166,107,0.4) 0%, transparent 42%), radial-gradient(circle at 86% 30%, rgba(118,47,59,0.45) 0%, transparent 40%)',
            }}
          />
          <div className="relative z-10 flex h-full items-center justify-between px-4 sm:px-6">
            <div className="hidden sm:block">
              <p className="text-[11px] uppercase tracking-[0.2em] text-[#C6A66B] font-bold">
                Identitas Terverifikasi
              </p>
              <p className="mt-0.5 text-xs text-[#F8F5ED]/85">
                Portal Administrasi Pondok Pesantren Ulumul Qur&apos;an Putra
              </p>
            </div>
            <div className="ml-auto flex items-center gap-2.5 rounded-xl bg-[#0B261F]/70 px-3 py-1.5 border border-[#C6A66B]/35">
              <SipondokLogo size="xs" decorative />
              <div className="text-right">
                <p className="text-[11px] font-bold tracking-[0.12em] text-[#FFFDF8] leading-none">
                  SIPONDOK
                </p>
                <p className="mt-0.5 text-[10px] text-[#C6A66B] leading-none">
                  Ulumul Qur&apos;an Putra
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 px-4 pb-5 sm:px-6 sm:pb-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:gap-4 min-w-0">
              <div className="relative z-10 -mt-10 sm:-mt-12 inline-flex w-fit shrink-0 rounded-full bg-[#FFFDF8] p-1 shadow-md ring-1 ring-[#C6A66B]/50 dark:bg-[#123D32]">
                <UserAvatar
                  name={namaLengkap || user.nama_lengkap}
                  src={activePhoto}
                  seed={user.username}
                  size="xl"
                  alt={`Foto profil ${user.nama_lengkap}`}
                />
              </div>

              <div className="min-w-0 space-y-1 sm:pt-3 sm:pb-0.5">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#194B3C] dark:text-[#C6A66B]">
                  {isAdmin
                    ? user.jabatan || 'Staf Administrasi Pondok'
                    : 'Portal Wali Santri'}
                </p>
                <h2 className="truncate text-xl font-bold tracking-tight text-[#252822] sm:text-2xl dark:text-[#F8F5ED]">
                  {user.nama_lengkap}
                </h2>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                  <span className="font-bold text-[#123D32] dark:text-[#F8F5ED]">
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
                  <span className="tabular-nums">
                    {user.no_wa || 'Belum ada nomor WA'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#E5DCCB] pt-3 text-xs text-[#5A5C52] sm:border-t-0 sm:pt-0 sm:pb-1 sm:text-right dark:border-[#C6A66B]/20 dark:text-[#C9C2B0]">
              <div>
                <p className="text-[11px] text-[#5A5C52] dark:text-[#C9C2B0]/80">
                  Akun Dibuat
                </p>
                <p className="font-bold text-[#252822] tabular-nums dark:text-[#F8F5ED]">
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
            className="luxury-card min-w-0 rounded-2xl p-4 sm:p-5 space-y-5"
          >
            <div className="border-b border-[#E5DCCB] pb-3 dark:border-[#C6A66B]/20">
              <h3 className="text-sm font-bold text-[#123D32] dark:text-[#F8F5ED]">
                Foto Profil Pengguna
              </h3>
              <p className="mt-0.5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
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

            <div className="border-t border-[#E5DCCB] pt-4 dark:border-[#C6A66B]/20">
              <h4 className="text-xs font-bold uppercase tracking-[0.12em] text-[#123D32] dark:text-[#C6A66B]">
                Ringkasan Akun
              </h4>
              <dl className="mt-2.5 divide-y divide-[#E5DCCB]/70 text-xs dark:divide-[#C6A66B]/15">
                <div className="flex justify-between gap-3 py-2">
                  <dt className="text-[#5A5C52] dark:text-[#C9C2B0]">
                    Username
                  </dt>
                  <dd className="font-bold text-[#252822] dark:text-[#F8F5ED]">
                    @{user.username}
                  </dd>
                </div>
                <div className="flex justify-between gap-3 py-2">
                  <dt className="text-[#5A5C52] dark:text-[#C9C2B0]">Peran</dt>
                  <dd className="text-right font-bold text-[#194B3C] dark:text-[#C6A66B]">
                    {roleLabel}
                  </dd>
                </div>
                <div className="flex justify-between gap-3 py-2">
                  <dt className="text-[#5A5C52] dark:text-[#C9C2B0]">
                    Tanggal Dibuat
                  </dt>
                  <dd className="text-right tabular-nums text-[#252822] dark:text-[#F8F5ED]">
                    {createdAtDisplay}
                  </dd>
                </div>
                <div className="flex justify-between gap-3 py-2">
                  <dt className="text-[#5A5C52] dark:text-[#C9C2B0]">
                    Penyimpanan
                  </dt>
                  <dd className="text-right font-bold text-[#194B3C] dark:text-[#C6A66B]">
                    Supabase Cloud
                  </dd>
                </div>
              </dl>
            </div>
          </section>

          {!isAdmin && (
            <section
              aria-label="Santri terhubung dengan akun wali"
              className="luxury-card min-w-0 rounded-2xl p-4 sm:p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#123D32] dark:text-[#F8F5ED]">
                  Santri Terhubung
                </h3>
                <span className="text-xs font-bold text-[#194B3C] tabular-nums dark:text-[#C6A66B]">
                  {anakList.length} Santri
                </span>
              </div>
              {anakList.length === 0 ? (
                <p className="text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                  Belum ada data santri yang tertaut dengan akun ini.
                </p>
              ) : (
                <ul className="divide-y divide-[#E5DCCB]/70 dark:divide-[#C6A66B]/15">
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
                        <p className="truncate text-xs font-bold text-[#252822] dark:text-[#F8F5ED]">
                          {anak.nama_santri}
                        </p>
                        <p className="truncate text-[11px] text-[#5A5C52] dark:text-[#C9C2B0]">
                          <span className="tabular-nums font-semibold">
                            {anak.nomor_induk}
                          </span>{' '}
                          · {anak.kelas}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <button
                type="button"
                onClick={() => setActiveRoute('wali-dashboard')}
                className="luxury-btn-outline inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold"
              >
                <Users className="h-3.5 w-3.5 text-[#123D32] dark:text-[#C6A66B]" aria-hidden="true" />
                <span>Lihat Profil Santri di Beranda</span>
              </button>
            </section>
          )}
        </aside>

        {/* Right Column */}
        <section className="luxury-card lg:col-span-8 min-w-0 rounded-2xl p-5 sm:p-6">
          {tab === 'pribadi' ? (
            <form onSubmit={handleSaveProfile} className="space-y-5">
              <div className="border-b border-[#E5DCCB] pb-4 dark:border-[#C6A66B]/20">
                <h3 className="text-base font-bold text-[#123D32] dark:text-[#F8F5ED]">
                  {isAdmin
                    ? 'Informasi Pribadi Staf Administrasi'
                    : 'Informasi Pribadi Wali Santri'}
                </h3>
                <p className="mt-0.5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                  {isAdmin
                    ? 'Perbarui nama tampilan, nomor WhatsApp layanan, email, jabatan, dan foto profil Anda.'
                    : 'Anda dapat memperbarui informasi pribadi dan foto profil untuk akun wali Anda sendiri.'}
                </p>
              </div>

              {profileError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-[#762F3B]/40 bg-[#762F3B]/10 px-3.5 py-2.5 text-xs text-[#762F3B] dark:border-[#A14A58]/50 dark:bg-[#762F3B]/25 dark:text-[#F8F5ED]"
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
                    className="mb-1.5 block text-xs font-bold text-[#252822] dark:text-[#F8F5ED]"
                  >
                    Nama Lengkap
                  </label>
                  <input
                    id="profil-nama"
                    type="text"
                    value={namaLengkap}
                    onChange={(e) => setNamaLengkap(e.target.value)}
                    placeholder="Masukkan nama lengkap"
                    className="luxury-input px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label
                    htmlFor="profil-wa"
                    className="mb-1.5 block text-xs font-bold text-[#252822] dark:text-[#F8F5ED]"
                  >
                    Nomor WhatsApp
                  </label>
                  <div className="relative">
                    <Phone
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#C6A66B]"
                      aria-hidden="true"
                    />
                    <input
                      id="profil-wa"
                      type="text"
                      value={noWa}
                      onChange={(e) => setNoWa(e.target.value)}
                      placeholder="081234567890"
                      className="luxury-input py-2.5 pl-9 pr-3 text-sm tabular-nums"
                    />
                  </div>
                  {!waLooksValid && (
                    <p className="mt-1 text-[11px] text-[#762F3B] dark:text-[#F2ECE0]">
                      Gunakan 9–15 digit angka agar valid untuk pengiriman WA.
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="profil-email"
                    className="mb-1.5 block text-xs font-bold text-[#252822] dark:text-[#F8F5ED]"
                  >
                    Email Kontak (Opsional)
                  </label>
                  <div className="relative">
                    <Mail
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#C6A66B]"
                      aria-hidden="true"
                    />
                    <input
                      id="profil-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nama@contoh.sch.id"
                      className="luxury-input py-2.5 pl-9 pr-3 text-sm"
                    />
                  </div>
                </div>

                {isAdmin && (
                  <div>
                    <label
                      htmlFor="profil-username"
                      className="mb-1.5 block text-xs font-bold text-[#252822] dark:text-[#F8F5ED]"
                    >
                      Username Login
                    </label>
                    <input
                      id="profil-username"
                      type="text"
                      value={user.username}
                      readOnly
                      className="luxury-surface-soft w-full cursor-not-allowed rounded-xl px-3.5 py-2.5 text-sm text-[#5A5C52] dark:text-[#C9C2B0]"
                    />
                    <p className="mt-1 text-[11px] text-[#5A5C52] dark:text-[#C9C2B0]/80">
                      Username bersifat tetap sebagai identitas akun staf.
                    </p>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="profil-jabatan"
                    className="mb-1.5 block text-xs font-bold text-[#252822] dark:text-[#F8F5ED]"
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
                      className="luxury-input px-3.5 py-2.5 text-sm"
                    />
                  ) : (
                    <input
                      id="profil-jabatan"
                      type="text"
                      value={roleLabel}
                      readOnly
                      className="luxury-surface-soft w-full cursor-not-allowed rounded-xl px-3.5 py-2.5 text-sm text-[#5A5C52] dark:text-[#C9C2B0]"
                    />
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#E5DCCB] pt-4 dark:border-[#C6A66B]/20">
                <button
                  type="button"
                  onClick={handleResetForm}
                  disabled={!hasAnyUnsaved || savingProfile}
                  className="luxury-btn-outline rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="luxury-btn-emerald inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-bold disabled:opacity-60"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#C6A66B]" aria-hidden="true" />
                  <span>
                    {savingProfile ? 'Menyimpan...' : 'Simpan Perubahan'}
                  </span>
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-6">
              <div className="border-b border-[#E5DCCB] pb-4 dark:border-[#C6A66B]/20">
                <h3 className="text-base font-bold text-[#123D32] dark:text-[#F8F5ED]">
                  Pengaturan Akun &amp; Preferensi
                </h3>
                <p className="mt-0.5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                  {isAdmin
                    ? 'Kelola tampilan antarmuka, kata sandi Supabase Auth, dan hak akses Anda.'
                    : 'Kelola tampilan antarmuka, PIN login 6 angka, dan hak akses akun Wali Santri.'}
                </p>
              </div>

              {/* Preferensi Tema */}
              <div className="luxury-surface-soft flex flex-col gap-3 rounded-xl p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#123D32] dark:text-[#F8F5ED]">
                    Tema Tampilan Aplikasi
                  </p>
                  <p className="mt-0.5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                    Saat ini menggunakan{' '}
                    <span className="font-bold text-[#252822] dark:text-[#C6A66B]">
                      {darkMode ? 'Deep Emerald Gelap' : 'Luxury Ivory Terang'}
                    </span>
                    .
                  </p>
                </div>
                <button
                  type="button"
                  onClick={toggleDarkMode}
                  className="luxury-btn-outline inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-bold shrink-0"
                >
                  {darkMode ? (
                    <>
                      <Sun
                        className="h-3.5 w-3.5 text-[#C6A66B]"
                        aria-hidden="true"
                      />
                      <span>Ganti ke Ivory Terang</span>
                    </>
                  ) : (
                    <>
                      <Moon className="h-3.5 w-3.5 text-[#123D32]" aria-hidden="true" />
                      <span>Ganti ke Emerald Gelap</span>
                    </>
                  )}
                </button>
              </div>

              {/* Form Keamanan Kata Sandi (Khusus Staf Admin) */}
              {isAdmin && (
                <form
                  onSubmit={handlePasswordSubmit}
                  className="luxury-surface-soft space-y-4 rounded-xl p-4 sm:p-5"
                >
                  <div className="flex items-start gap-2.5">
                    <KeyRound
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#C6A66B]"
                      aria-hidden="true"
                    />
                    <div>
                      <h4 className="text-sm font-bold text-[#123D32] dark:text-[#F8F5ED]">
                        Perbarui Kata Sandi
                      </h4>
                      <p className="mt-0.5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                        Kata sandi diperbarui langsung melalui layanan Supabase Auth.
                      </p>
                    </div>
                  </div>

                  {passwordError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-xl border border-[#762F3B]/40 bg-[#762F3B]/10 px-3 py-2 text-xs text-[#762F3B] dark:border-[#A14A58]/50 dark:bg-[#762F3B]/25 dark:text-[#F8F5ED]"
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
                        className="mb-1 block text-xs font-bold text-[#252822] dark:text-[#F8F5ED]"
                      >
                        Sandi Saat Ini
                      </label>
                      <input
                        id="pw-current"
                        type="password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="••••••••"
                        className="luxury-input px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="pw-new"
                        className="mb-1 block text-xs font-bold text-[#252822] dark:text-[#F8F5ED]"
                      >
                        Sandi Baru
                      </label>
                      <input
                        id="pw-new"
                        type="password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Min. 6 karakter"
                        className="luxury-input px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="pw-confirm"
                        className="mb-1 block text-xs font-bold text-[#252822] dark:text-[#F8F5ED]"
                      >
                        Konfirmasi Sandi Baru
                      </label>
                      <input
                        id="pw-confirm"
                        type="password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Ulangi sandi baru"
                        className="luxury-input px-3 py-2 text-xs"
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
                      className="luxury-btn-outline rounded-xl px-3.5 py-2 text-xs font-bold"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={savingPassword}
                      className="luxury-btn-emerald rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-60"
                    >
                      {savingPassword ? 'Menyimpan...' : 'Perbarui Kata Sandi'}
                    </button>
                  </div>
                </form>
              )}

              {!isAdmin && (
                <form
                  onSubmit={handleUpdateWaliPin}
                  className="luxury-surface-soft space-y-4 rounded-xl p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <ShieldCheck
                        className="mt-0.5 h-4 w-4 shrink-0 text-[#C6A66B]"
                        aria-hidden="true"
                      />
                      <div>
                        <h4 className="text-sm font-bold text-[#123D32] dark:text-[#F8F5ED]">
                          PIN Login Wali Santri (6 Angka)
                        </h4>
                        <p className="mt-0.5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                          {waliHasPin
                            ? 'Gunakan PIN 6 angka untuk masuk langsung di halaman login tanpa Google OAuth berulang.'
                            : 'Atur PIN 6 angka untuk mempermudah login portal wali pada kunjungan berikutnya.'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowPinDigits((prev) => !prev)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#C6A66B] hover:underline"
                    >
                      {showPinDigits ? (
                        <>
                          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Sembunyikan</span>
                        </>
                      ) : (
                        <>
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Lihat Angka</span>
                        </>
                      )}
                    </button>
                  </div>

                  {pinError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-xl border border-[#762F3B]/40 bg-[#762F3B]/10 px-3 py-2 text-xs text-[#762F3B] dark:border-[#A14A58]/50 dark:bg-[#762F3B]/25 dark:text-[#F8F5ED]"
                    >
                      <AlertCircle
                        className="mt-0.5 h-4 w-4 shrink-0"
                        aria-hidden="true"
                      />
                      <span>{pinError}</span>
                    </div>
                  )}

                  <div
                    className={`grid grid-cols-1 gap-3.5 ${
                      waliHasPin ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
                    }`}
                  >
                    {waliHasPin && (
                      <div>
                        <label
                          htmlFor="pin-current"
                          className="mb-1 block text-xs font-bold text-[#252822] dark:text-[#F8F5ED]"
                        >
                          PIN Lama
                        </label>
                        <input
                          id="pin-current"
                          type={showPinDigits ? 'text' : 'password'}
                          inputMode="numeric"
                          maxLength={6}
                          value={currentPin}
                          onChange={(e) =>
                            setCurrentPin(
                              e.target.value.replace(/\D/g, '').slice(0, 6)
                            )
                          }
                          placeholder="6 digit lama"
                          className="luxury-input px-3 py-2 text-xs font-bold tracking-[0.28em] tabular-nums"
                        />
                      </div>
                    )}
                    <div>
                      <label
                        htmlFor="pin-new"
                        className="mb-1 block text-xs font-bold text-[#252822] dark:text-[#F8F5ED]"
                      >
                        PIN Baru (6 Angka)
                      </label>
                      <input
                        id="pin-new"
                        type={showPinDigits ? 'text' : 'password'}
                        inputMode="numeric"
                        maxLength={6}
                        value={newPin}
                        onChange={(e) =>
                          setNewPin(
                            e.target.value.replace(/\D/g, '').slice(0, 6)
                          )
                        }
                        placeholder="6 digit angka"
                        className="luxury-input px-3 py-2 text-xs font-bold tracking-[0.28em] tabular-nums"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="pin-confirm"
                        className="mb-1 block text-xs font-bold text-[#252822] dark:text-[#F8F5ED]"
                      >
                        Konfirmasi PIN Baru
                      </label>
                      <input
                        id="pin-confirm"
                        type={showPinDigits ? 'text' : 'password'}
                        inputMode="numeric"
                        maxLength={6}
                        value={confirmNewPin}
                        onChange={(e) =>
                          setConfirmNewPin(
                            e.target.value.replace(/\D/g, '').slice(0, 6)
                          )
                        }
                        placeholder="Ulangi 6 angka"
                        className="luxury-input px-3 py-2 text-xs font-bold tracking-[0.28em] tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setCurrentPin('');
                        setNewPin('');
                        setConfirmNewPin('');
                        setPinError('');
                      }}
                      className="luxury-btn-outline rounded-xl px-3.5 py-2 text-xs font-bold"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={savingPin}
                      className="luxury-btn-emerald rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-60"
                    >
                      {savingPin
                        ? 'Menyimpan...'
                        : waliHasPin
                          ? 'Perbarui PIN Login'
                          : 'Simpan PIN Login'}
                    </button>
                  </div>
                </form>
              )}

              <div className="luxury-surface-soft rounded-xl p-4 text-xs">
                <p className="font-bold text-[#123D32] dark:text-[#C6A66B]">
                  Hak Akses &amp; Batasan Peran
                </p>
                <p className="mt-1 leading-relaxed text-[#5A5C52] dark:text-[#C9C2B0]">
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
