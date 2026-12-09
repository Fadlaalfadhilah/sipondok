import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Phone,
  ShieldCheck,
  User as UserIcon,
  Users,
} from 'lucide-react';
import { SipondokLogo } from '../ui/SipondokLogo';
import { useToast } from '../ui/ToastProvider';
import { useSipondokData } from '../../context/SipondokDataContext';
import { supabase } from '../../lib/supabase';
import { supabaseServerApi } from '../../services/supabaseApi';
import type { WaliAnakSummary, WaliSantriOption } from '../../types/sipondok';
import { isValidSixDigitPin } from '../../utils/sipondokLogic';

export function WaliPinSetupGate() {
  const {
    user,
    accessToken,
    waliHasPin,
    markWaliOnboardingComplete,
    refreshWaliPinStatus,
    getWaliAnak,
    setSelectedWaliSantriId,
    logout,
  } = useSipondokData();
  const { showToast } = useToast();

  const [loadingInit, setLoadingInit] = useState(true);
  const [linkedAnak, setLinkedAnak] = useState<WaliAnakSummary[]>([]);
  const [santriOptions, setSantriOptions] = useState<WaliSantriOption[]>([]);
  const [optionsError, setOptionsError] = useState('');

  // Langkah 1: Pilih Kelas -> Pilih Anak (wajib jika belum ada anak tertaut)
  const [selectedKelas, setSelectedKelas] = useState('');
  const [selectedSantriId, setSelectedSantriId] = useState('');

  // Langkah 2: Data Pribadi Wali
  const [namaLengkap, setNamaLengkap] = useState(user?.nama_lengkap ?? '');
  const [noWa, setNoWa] = useState(user?.no_wa ?? '');
  const [username, setUsername] = useState(user?.username ?? '');

  // Langkah 3: Buat PIN 6 Angka (sistem bank tanpa password)
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!user) return;
    setNamaLengkap(user.nama_lengkap ?? '');
    setNoWa(user.no_wa ?? '');
    setUsername(user.username ?? '');
  }, [user]);

  async function loadOnboardingContext() {
    setLoadingInit(true);
    setOptionsError('');
    try {
      const [anakRows, optionsRes] = await Promise.all([
        getWaliAnak().catch(() => [] as WaliAnakSummary[]),
        supabaseServerApi.getWaliSantriOptions().catch((err) => {
          setOptionsError(
            err instanceof Error
              ? err.message
              : 'Gagal memuat daftar kelas & santri dari database.'
          );
          return { options: [] as WaliSantriOption[] };
        }),
      ]);
      setLinkedAnak(anakRows);
      setSantriOptions(optionsRes.options);
    } finally {
      setLoadingInit(false);
    }
  }

  useEffect(() => {
    if (user?.role === 'wali_santri' && waliHasPin === false) {
      void loadOnboardingContext();
    }
  }, [user?.id, user?.role, waliHasPin]);

  const kelasOptions = useMemo(() => {
    const unique = Array.from(
      new Set(santriOptions.map((s) => s.kelas.trim()).filter(Boolean))
    );
    return unique.sort((a, b) =>
      a.localeCompare(b, 'id', { numeric: true, sensitivity: 'base' })
    );
  }, [santriOptions]);

  const santriInSelectedKelas = useMemo(() => {
    if (!selectedKelas) return [];
    return santriOptions
      .filter((s) => s.kelas.trim() === selectedKelas)
      .sort((a, b) => a.nama_santri.localeCompare(b.nama_santri, 'id'));
  }, [santriOptions, selectedKelas]);

  const selectedSantriObj = useMemo(
    () => santriOptions.find((s) => String(s.id) === selectedSantriId) ?? null,
    [santriOptions, selectedSantriId]
  );

  if (!user || user.role !== 'wali_santri') return null;

  if (waliHasPin === null) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] dark:bg-[#0B261F] flex items-center justify-center px-4">
        <div className="luxury-card w-full max-w-md rounded-2xl p-6 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#123D32] text-[#C6A66B]">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h1 className="text-base font-bold text-[#123D32] dark:text-[#FFFDF8]">
              Memeriksa Status Akun Wali
            </h1>
            <p className="text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
              Menyiapkan pemeriksaan data santri dan PIN keamanan 6 angka Anda...
            </p>
          </div>
          <div className="flex items-center justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => void refreshWaliPinStatus().catch(() => undefined)}
              className="luxury-btn-outline rounded-xl px-3.5 py-2 text-xs font-semibold"
            >
              Periksa Ulang
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="luxury-btn-outline inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-[#762F3B] dark:text-[#E89AA6]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const needsChildSelection = linkedAnak.length === 0;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg('');

    const cleanNama = namaLengkap.trim();
    const cleanUsername = username.trim().toLowerCase();
    const cleanWa = noWa.trim();
    const cleanPin = pin.replace(/\D/g, '').slice(0, 6);
    const cleanConfirm = confirmPin.replace(/\D/g, '').slice(0, 6);

    if (needsChildSelection) {
      if (!selectedKelas || !selectedSantriObj) {
        setErrorMsg(
          'Silakan pilih kelas terlebih dahulu lalu pilih nama putra Anda dari dropdown.'
        );
        return;
      }
      if (selectedSantriObj.already_linked) {
        setErrorMsg(
          `Santri ${selectedSantriObj.nama_santri} (${selectedSantriObj.nomor_induk}) sudah terhubung ke akun wali lain.`
        );
        return;
      }
    }

    if (cleanNama.length < 2) {
      setErrorMsg('Nama lengkap wali santri wajib diisi (minimal 2 karakter).');
      return;
    }
    if (!/^[a-z0-9._-]{3,50}$/.test(cleanUsername)) {
      setErrorMsg(
        'Username wajib 3–50 karakter (huruf kecil, angka, titik, garis bawah, atau tanda hubung).'
      );
      return;
    }
    const waDigits = cleanWa.replace(/\D/g, '');
    if (waDigits.length < 9 || waDigits.length > 16) {
      setErrorMsg(
        'Masukkan nomor WhatsApp aktif yang valid (9–16 digit angka, contoh: 081234567890).'
      );
      return;
    }
    if (!isValidSixDigitPin(cleanPin)) {
      setErrorMsg('PIN harus terdiri dari tepat 6 digit angka (0–9).');
      return;
    }
    if (cleanPin !== cleanConfirm) {
      setErrorMsg('Konfirmasi PIN tidak cocok. Mohon ketik ulang dengan sama.');
      return;
    }

    setSaving(true);
    try {
      let token = accessToken;
      if (!token && supabase) {
        token =
          (await supabase.auth.getSession()).data.session?.access_token ?? null;
      }
      if (!token) {
        throw new Error('Sesi akun tidak ditemukan. Silakan masuk ulang.');
      }

      const res = await supabaseServerApi.completeWaliOnboarding(token, {
        nama_lengkap: cleanNama,
        username: cleanUsername,
        no_wa: cleanWa,
        email: user?.email || undefined,
        santri_id: selectedSantriObj ? selectedSantriObj.id : undefined,
        pin: cleanPin,
        confirmPin: cleanConfirm,
      });

      if (res.linkedSantri?.id) {
        setSelectedWaliSantriId(res.linkedSantri.id);
      }

      markWaliOnboardingComplete(res.user);
      showToast({
        variant: 'success',
        title: 'Aktivasi Akun & PIN Berhasil',
        message: res.linkedSantri
          ? `Terhubung ke ${res.linkedSantri.nama_santri} (${res.linkedSantri.kelas}). PIN 6 angka aktif untuk login berikutnya.`
          : 'PIN 6 angka aktif. Anda dapat langsung menggunakan PIN ini untuk login berikutnya.',
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyelesaikan aktivasi akun.'
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF7F2] dark:bg-[#0B261F] flex flex-col items-center justify-center px-4 py-8">
      <div className="luxury-card w-full max-w-lg rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="flex items-center justify-between gap-3 border-b border-[#E5DCCB] pb-4 dark:border-[#C6A66B]/20">
          <div className="flex items-center gap-3 min-w-0">
            <SipondokLogo size="md" />
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#C6A66B]">
                Aktivasi Portal Wali Santri
              </p>
              <h1 className="text-base font-bold text-[#123D32] dark:text-[#FFFDF8] truncate">
                {needsChildSelection
                  ? 'Pilih Anak, Lengkapi Data & Buat PIN'
                  : 'Buat PIN Keamanan 6 Angka'}
              </h1>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            className="luxury-btn-outline inline-flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold"
          >
            <LogOut className="h-3.5 w-3.5 text-[#C6A66B]" />
            <span>Keluar</span>
          </button>
        </div>

        <div className="luxury-surface-soft rounded-xl p-3.5 text-xs space-y-1">
          <p className="font-bold text-[#123D32] dark:text-[#FFFDF8]">
            Assalamu&apos;alaikum, {user.nama_lengkap}
          </p>
          <p className="leading-relaxed text-[#5A5C52] dark:text-[#C9C2B0]">
            {needsChildSelection
              ? 'Karena ini login pertama Anda dengan Google, silakan pilih kelas dan nama putra Anda, lengkapi data kontak wali, lalu buat PIN 6 angka seperti sistem perbankan untuk login selanjutnya.'
              : 'Silakan buat PIN baru 6 angka untuk akun wali Anda agar dapat masuk langsung di kunjungan berikutnya tanpa password.'}
          </p>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-[#762F3B]/45 bg-[#FFFDF8] px-3.5 py-2.5 text-xs text-[#762F3B] dark:bg-[#2A1418] dark:text-[#E89AA6]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {loadingInit ? (
          <div className="space-y-3 py-4">
            <div className="luxury-skeleton h-12 rounded-xl" />
            <div className="luxury-skeleton h-12 rounded-xl" />
            <div className="luxury-skeleton h-12 rounded-xl" />
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Bagian 1: Pilih Anak Berdasarkan Kelas atau Tampilkan Anak Tertaut */}
            {needsChildSelection ? (
              <div className="space-y-3 rounded-xl border border-[#C6A66B]/45 bg-[#FFFDF8] p-4 dark:bg-[#0B261F]/70">
                <div className="flex items-center justify-between gap-2">
                  <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#123D32] dark:text-[#C6A66B]">
                    <Users className="h-3.5 w-3.5" />
                    <span>1. Pilih Putra Anda Berdasarkan Kelas</span>
                  </p>
                  {optionsError && (
                    <button
                      type="button"
                      onClick={() => void loadOnboardingContext()}
                      className="text-[11px] font-bold text-[#123D32] hover:underline dark:text-[#C6A66B]"
                    >
                      Muat Ulang
                    </button>
                  )}
                </div>

                {optionsError && (
                  <p className="text-[11px] text-[#762F3B] dark:text-[#E89AA6]">
                    {optionsError}
                  </p>
                )}

                <div>
                  <label
                    htmlFor="onb-kelas"
                    className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
                  >
                    Pilih Kelas Santri
                  </label>
                  <select
                    id="onb-kelas"
                    required
                    value={selectedKelas}
                    onChange={(e) => {
                      setSelectedKelas(e.target.value);
                      setSelectedSantriId('');
                    }}
                    className="luxury-input px-3.5 py-2.5 text-sm font-medium"
                  >
                    <option value="">
                      {kelasOptions.length === 0
                        ? 'Belum ada data kelas santri aktif'
                        : '-- Pilih Kelas Terlebih Dahulu --'}
                    </option>
                    {kelasOptions.map((kelas) => (
                      <option key={kelas} value={kelas}>
                        {kelas}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="onb-santri"
                    className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
                  >
                    Pilih Nama Putra Anda
                  </label>
                  <select
                    id="onb-santri"
                    required
                    disabled={!selectedKelas}
                    value={selectedSantriId}
                    onChange={(e) => setSelectedSantriId(e.target.value)}
                    className="luxury-input px-3.5 py-2.5 text-sm font-medium disabled:opacity-60"
                  >
                    <option value="">
                      {!selectedKelas
                        ? '-- Pilih Kelas Terlebih Dahulu --'
                        : santriInSelectedKelas.length === 0
                          ? 'Tidak ada santri aktif di kelas ini'
                          : '-- Pilih Nama Anak pada Kelas Ini --'}
                    </option>
                    {santriInSelectedKelas.map((s) => (
                      <option
                        key={s.id}
                        value={String(s.id)}
                        disabled={s.already_linked}
                      >
                        {s.nama_santri} — NIS {s.nomor_induk}
                        {s.already_linked ? ' (Sudah Terhubung Wali)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : (
              <div className="space-y-2 rounded-xl border border-[#C6A66B]/45 bg-[#FFFDF8] p-4 dark:bg-[#0B261F]/70">
                <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#123D32] dark:text-[#C6A66B]">
                  <Users className="h-3.5 w-3.5" />
                  <span>Santri Terhubung dengan Akun Anda</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  {linkedAnak.map((anak) => (
                    <span
                      key={anak.id}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#C6A66B]/40 bg-[#F2ECE0] px-2.5 py-1 text-xs font-bold text-[#123D32] dark:bg-[#123D32] dark:text-[#FFFDF8]"
                    >
                      <span>{anak.nama_santri}</span>
                      <span className="text-[11px] opacity-80">
                        ({anak.kelas} · NIS {anak.nomor_induk})
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Bagian 2: Data Pribadi Wali Santri */}
            <div className="space-y-3 rounded-xl border border-[#E5DCCB] bg-[#FFFDF8] p-4 dark:border-[#C6A66B]/20 dark:bg-[#0B261F]/70">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#123D32] dark:text-[#C6A66B]">
                <UserIcon className="h-3.5 w-3.5" />
                <span>
                  {needsChildSelection
                    ? '2. Lengkapi Data Wali Santri'
                    : 'Data Wali Santri'}
                </span>
              </p>

              <div>
                <label
                  htmlFor="onb-nama"
                  className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
                >
                  Nama Lengkap Wali Santri
                </label>
                <input
                  id="onb-nama"
                  type="text"
                  required
                  value={namaLengkap}
                  onChange={(e) => setNamaLengkap(e.target.value)}
                  placeholder="Contoh: Bpk. Hendra Kusuma"
                  className="luxury-input px-3.5 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="onb-wa"
                    className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
                  >
                    Nomor WhatsApp Aktif (Wajib)
                  </label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#C6A66B]" />
                    <input
                      id="onb-wa"
                      type="tel"
                      required
                      value={noWa}
                      onChange={(e) => setNoWa(e.target.value)}
                      placeholder="081234567890"
                      className="luxury-input py-2 pl-8 pr-3 text-sm tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="onb-username"
                    className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
                  >
                    Username Login PIN
                  </label>
                  <input
                    id="onb-username"
                    type="text"
                    required
                    value={username}
                    onChange={(e) =>
                      setUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))
                    }
                    placeholder="wali.hendra"
                    className="luxury-input px-3.5 py-2 text-sm"
                  />
                </div>
              </div>

              {user.email && (
                <div>
                  <label
                    htmlFor="onb-email"
                    className="block text-xs font-semibold text-[#123D32] mb-1 dark:text-[#E5DCCB]"
                  >
                    Email Google Terhubung
                  </label>
                  <input
                    id="onb-email"
                    type="email"
                    value={user.email}
                    readOnly
                    className="luxury-surface-soft w-full cursor-not-allowed rounded-xl px-3.5 py-2 text-xs text-[#5A5C52] dark:text-[#C9C2B0]"
                  />
                </div>
              )}
            </div>

            {/* Bagian 3: Buat PIN Login 6 Angka */}
            <div className="space-y-3 rounded-xl border border-[#E5DCCB] bg-[#FFFDF8] p-4 dark:border-[#C6A66B]/20 dark:bg-[#0B261F]/70">
              <div className="flex items-center justify-between gap-2">
                <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#123D32] dark:text-[#C6A66B]">
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>
                    {needsChildSelection
                      ? '3. Buat PIN Login (6 Angka)'
                      : 'Buat PIN Login (6 Angka)'}
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() => setShowPin((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#C6A66B] hover:underline"
                >
                  {showPin ? (
                    <>
                      <EyeOff className="h-3 w-3" />
                      <span>Sembunyikan</span>
                    </>
                  ) : (
                    <>
                      <Eye className="h-3 w-3" />
                      <span>Lihat Angka</span>
                    </>
                  )}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="first-pin"
                    className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
                  >
                    PIN Baru (6 Digit)
                  </label>
                  <input
                    id="first-pin"
                    type={showPin ? 'text' : 'password'}
                    inputMode="numeric"
                    autoComplete="new-password"
                    maxLength={6}
                    required
                    value={pin}
                    onChange={(e) =>
                      setPin(e.target.value.replace(/\D/g, '').slice(0, 6))
                    }
                    placeholder="••••••"
                    className="luxury-input px-3.5 py-2.5 text-center text-lg font-bold tracking-[0.4em] tabular-nums"
                  />
                </div>

                <div>
                  <label
                    htmlFor="first-pin-confirm"
                    className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
                  >
                    Ulangi PIN (Konfirmasi)
                  </label>
                  <input
                    id="first-pin-confirm"
                    type={showPin ? 'text' : 'password'}
                    inputMode="numeric"
                    autoComplete="new-password"
                    maxLength={6}
                    required
                    value={confirmPin}
                    onChange={(e) =>
                      setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6))
                    }
                    placeholder="••••••"
                    className="luxury-input px-3.5 py-2.5 text-center text-lg font-bold tracking-[0.4em] tabular-nums"
                  />
                </div>
              </div>

              <div className="flex items-start gap-2 text-[11px] text-[#5A5C52] dark:text-[#C9C2B0]">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C6A66B]" />
                <span>
                  Akun Wali Santri memakai PIN 6 angka tanpa password. Pada kunjungan berikutnya Anda cukup masuk pakai Email / Username / NIS Anak + PIN ini.
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="luxury-btn-emerald inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold disabled:opacity-50"
            >
              <ShieldCheck className="h-4 w-4 text-[#C6A66B]" />
              <span>
                {saving
                  ? 'Menyimpan Data & Mengaktifkan PIN...'
                  : needsChildSelection
                    ? 'Simpan Data, Tautkan Anak & Aktifkan PIN'
                    : 'Aktifkan PIN & Masuk Portal Wali'}
              </span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
