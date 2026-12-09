import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { SipondokLogo } from '../ui/SipondokLogo';
import { useToast } from '../ui/ToastProvider';
import { useSipondokData } from '../../context/SipondokDataContext';
import { supabase } from '../../lib/supabase';
import { supabaseServerApi } from '../../services/supabaseApi';
import { isValidSixDigitPin } from '../../utils/sipondokLogic';

export function WaliPinSetupGate() {
  const {
    user,
    accessToken,
    waliHasPin,
    markWaliPinConfigured,
    refreshWaliPinStatus,
    logout,
  } = useSipondokData();
  const { showToast } = useToast();

  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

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
              Memeriksa Keamanan Akun Wali
            </h1>
            <p className="text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
              Sedang memastikan status PIN login 6 angka Anda...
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

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg('');

    const cleanPin = pin.replace(/\D/g, '').slice(0, 6);
    const cleanConfirm = confirmPin.replace(/\D/g, '').slice(0, 6);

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
        token = (await supabase.auth.getSession()).data.session?.access_token ?? null;
      }
      if (!token) {
        throw new Error('Sesi akun tidak ditemukan. Silakan masuk ulang.');
      }

      await supabaseServerApi.setWaliPin(token, {
        pin: cleanPin,
        confirmPin: cleanConfirm,
        mode: 'initial',
      });

      markWaliPinConfigured();
      showToast({
        variant: 'success',
        title: 'PIN Login Aktif',
        message:
          'PIN 6 angka tersimpan. Pada kunjungan berikutnya Anda dapat langsung masuk menggunakan PIN ini.',
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan PIN keamanan.'
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF7F2] dark:bg-[#0B261F] flex flex-col items-center justify-center px-4 py-8">
      <div className="luxury-card w-full max-w-md rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="flex items-center justify-between gap-3 border-b border-[#E5DCCB] pb-4 dark:border-[#C6A66B]/20">
          <div className="flex items-center gap-3 min-w-0">
            <SipondokLogo size="md" />
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#C6A66B]">
                Keamanan Portal Wali
              </p>
              <h1 className="text-base font-bold text-[#123D32] dark:text-[#FFFDF8] truncate">
                Buat PIN Login 6 Angka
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
            Ini adalah login pertama Anda (atau PIN telah direset Admin). Silakan buat{' '}
            <strong className="text-[#123D32] dark:text-[#C6A66B]">
              PIN 6 angka
            </strong>{' '}
            agar di kemudian hari Anda dapat masuk langsung dengan cepat tanpa harus login Google berulang kali.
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

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="first-pin"
                className="text-xs font-semibold text-[#123D32] dark:text-[#E5DCCB]"
              >
                PIN Baru (6 Digit Angka)
              </label>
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
            <input
              id="first-pin"
              type={showPin ? 'text' : 'password'}
              inputMode="numeric"
              autoComplete="new-password"
              maxLength={6}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="Contoh: 123456"
              className="luxury-input px-3.5 py-2.5 text-center text-lg font-bold tracking-[0.45em] tabular-nums"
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
              value={confirmPin}
              onChange={(e) =>
                setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6))
              }
              placeholder="Ketik ulang 6 angka"
              className="luxury-input px-3.5 py-2.5 text-center text-lg font-bold tracking-[0.45em] tabular-nums"
            />
          </div>

          <div className="flex items-start gap-2 text-[11px] text-[#5A5C52] dark:text-[#C9C2B0]">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C6A66B]" />
            <span>
              PIN disimpan terenkripsi di server. Hindari angka yang terlalu mudah ditebak seperti 111111.
            </span>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="luxury-btn-emerald inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold disabled:opacity-50"
          >
            <KeyRound className="h-4 w-4 text-[#C6A66B]" />
            <span>
              {saving ? 'Menyimpan PIN...' : 'Simpan PIN & Masuk Portal Wali'}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
}
