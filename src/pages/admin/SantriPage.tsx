import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Copy,
  Edit3,
  Eye,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  UserPlus,
  Users,
} from 'lucide-react';
import { DataPagination } from '../../components/ui/DataPagination';
import { EmptyState } from '../../components/ui/EmptyState';
import { TableRowsSkeleton } from '../../components/ui/LoadingSkeleton';
import { PhotoPickerField } from '../../components/ui/PhotoPickerField';
import { SantriClassSelector } from '../../components/ui/SantriClassSelector';
import { useToast } from '../../components/ui/ToastProvider';
import { UserAvatar } from '../../components/ui/UserAvatar';
import { useSipondokData } from '../../context/SipondokDataContext';
import { supabase } from '../../lib/supabase';
import { supabaseServerApi } from '../../services/supabaseApi';
import type {
  AuthUser,
  SantriRow,
  StatusAktifSantri,
} from '../../types/sipondok';
import {
  extractSortedKelasOptions,
  filterSantriByKelasAndQuery,
  isValidSixDigitPin,
  isValidWhatsAppContact,
} from '../../utils/sipondokLogic';

const PAGE_SIZE = 6;

export function SantriPage() {
  const {
    listSantri,
    listUsers,
    createSantri,
    updateSantri,
    updateSantriStatus,
    createUser,
    openSantriDetail,
    routeIntent,
    clearRouteIntent,
  } = useSipondokData();
  const { showToast } = useToast();
  const formCardRef = useRef<HTMLElement | null>(null);
  const nisInputRef = useRef<HTMLInputElement | null>(null);

  const [daftarSantri, setDaftarSantri] = useState<SantriRow[]>([]);
  const [daftarWaliUsers, setDaftarWaliUsers] = useState<
    Array<AuthUser & { created_at: string }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [query, setQuery] = useState('');
  const [kelasFilter, setKelasFilter] = useState('');
  const [allKelasOptions, setAllKelasOptions] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState<'' | StatusAktifSantri>('');
  const [page, setPage] = useState(1);

  // Form Santri
  const [editingId, setEditingId] = useState<number | undefined>(undefined);
  const [nomorInduk, setNomorInduk] = useState('');
  const [namaSantri, setNamaSantri] = useState('');
  const [kelas, setKelas] = useState('');
  const [namaWali, setNamaWali] = useState('');
  const [noWaWali, setNoWaWali] = useState('');
  const [waliUserId, setWaliUserId] = useState<string>('');
  const [statusAktif, setStatusAktif] = useState<StatusAktifSantri>('aktif');
  const [currentFotoSantri, setCurrentFotoSantri] = useState<string | null>(null);
  const [stagedFotoSantri, setStagedFotoSantri] = useState<
    string | null | undefined
  >(undefined);
  const [stagedFotoFile, setStagedFotoFile] = useState<File | null>(null);
  const [savingSantri, setSavingSantri] = useState(false);
  const [formError, setFormError] = useState('');
  const [editingKodeVerifikasi, setEditingKodeVerifikasi] = useState<
    string | null
  >(null);
  const [generatingCodeId, setGeneratingCodeId] = useState<number | null>(null);

  // Form Buat Akun Wali
  const [waliNama, setWaliNama] = useState('');
  const [waliUsername, setWaliUsername] = useState('');
  const [waliWa, setWaliWa] = useState('');
  const [waliPin, setWaliPin] = useState('');
  const [waliLinkSantriId, setWaliLinkSantriId] = useState('');
  const [savingUser, setSavingUser] = useState(false);
  const [userError, setUserError] = useState('');

  async function loadAll(qVal = query, stVal = statusFilter) {
    setLoading(true);
    setLoadError('');
    try {
      const [santriRows, usersRows] = await Promise.all([
        listSantri(qVal, stVal),
        listUsers(),
      ]);
      setDaftarSantri(santriRows);
      if (!qVal.trim() && !stVal) {
        setAllKelasOptions(extractSortedKelasOptions(santriRows));
      }
      setDaftarWaliUsers(usersRows.filter((u) => u.role === 'wali_santri'));
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Gagal memuat data santri dari server.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll('', '');
  }, []);

  useEffect(() => {
    if (routeIntent?.editSantriId && daftarSantri.length > 0) {
      const target = daftarSantri.find(
        (s) => s.id === routeIntent.editSantriId
      );
      if (target) {
        startEdit(target);
        formCardRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }
      clearRouteIntent();
    }
  }, [routeIntent, daftarSantri, clearRouteIntent]);

  function resetSantriForm() {
    setEditingId(undefined);
    setNomorInduk('');
    setNamaSantri('');
    setKelas('');
    setNamaWali('');
    setNoWaWali('');
    setWaliUserId('');
    setStatusAktif('aktif');
    setCurrentFotoSantri(null);
    setStagedFotoSantri(undefined);
    setStagedFotoFile(null);
    setEditingKodeVerifikasi(null);
    setFormError('');
  }

  function startEdit(s: SantriRow) {
    setEditingId(s.id);
    setNomorInduk(s.nomor_induk);
    setNamaSantri(s.nama_santri);
    setKelas(s.kelas);
    setNamaWali(s.nama_wali);
    setNoWaWali(s.no_wa_wali);
    setWaliUserId(s.wali_user_id ? String(s.wali_user_id) : '');
    setStatusAktif(s.status_aktif);
    setCurrentFotoSantri(s.foto_santri ?? null);
    setStagedFotoSantri(undefined);
    setStagedFotoFile(null);
    setEditingKodeVerifikasi(s.kode_verifikasi ?? null);
    setFormError('');
    formCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  async function handleGenerateVerificationCode(targetSantriId: number) {
    if (!supabase) return;
    setGeneratingCodeId(targetSantriId);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error('Sesi Admin tidak ditemukan. Silakan login ulang.');
      }
      const res = await supabaseServerApi.generateSantriVerificationCode(
        session.access_token,
        targetSantriId
      );
      if (editingId === targetSantriId) {
        setEditingKodeVerifikasi(res.kode_verifikasi);
      }
      showToast({
        variant: 'success',
        title: 'Kode Verifikasi Pondok Dibuat',
        message: `Kode untuk ${res.nama_santri} (${res.nomor_induk}): ${res.kode_verifikasi}`,
      });
      await loadAll();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal Membuat Kode Verifikasi',
        message:
          err instanceof Error
            ? err.message
            : 'Terjadi kesalahan saat menerbitkan kode.',
      });
    } finally {
      setGeneratingCodeId(null);
    }
  }

  async function handleSaveSantri(e: FormEvent) {
    e.preventDefault();
    setFormError('');
    setSavingSantri(true);

    try {
      const payload = {
        nomor_induk: nomorInduk.trim(),
        nama_santri: namaSantri.trim(),
        kelas: kelas.trim(),
        nama_wali: namaWali.trim(),
        no_wa_wali: noWaWali.trim(),
        wali_user_id: waliUserId || null,
        status_aktif: statusAktif,
        foto_santri:
          stagedFotoSantri !== undefined
            ? stagedFotoSantri
            : currentFotoSantri,
        fotoFile: stagedFotoFile,
      };

      if (editingId) {
        await updateSantri(editingId, payload);
        showToast({
          variant: 'success',
          title: 'Data Santri Diperbarui',
          message: `${payload.nama_santri} (${payload.nomor_induk}) berhasil disimpan.`,
        });
      } else {
        await createSantri(payload);
        showToast({
          variant: 'success',
          title: 'Santri Baru Ditambahkan',
          message: `${payload.nama_santri} (${payload.nomor_induk}) berhasil dicatat.`,
        });
      }

      resetSantriForm();
      await loadAll();
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan data santri ke database.'
      );
    } finally {
      setSavingSantri(false);
    }
  }

  async function handleChangeStatus(id: number, nextStatus: StatusAktifSantri) {
    setFormError('');
    try {
      await updateSantriStatus(id, nextStatus);
      showToast({
        variant: 'info',
        title: `Status Diubah ke "${nextStatus}"`,
        message: 'Seluruh riwayat pembayaran & tabungan tetap tersimpan aman.',
      });
      await loadAll();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal mengubah status santri.'
      );
    }
  }

  async function handleCreateWaliUser(e: FormEvent) {
    e.preventDefault();
    setUserError('');
    if (!waliNama.trim() || !waliUsername.trim()) {
      setUserError('Nama wali dan username wajib diisi.');
      return;
    }
    const cleanPin = waliPin.replace(/\D/g, '').slice(0, 6);
    if (cleanPin.length > 0 && !isValidSixDigitPin(cleanPin)) {
      setUserError(
        'PIN awal harus tepat 6 digit angka (atau kosongkan agar Wali membuat PIN sendiri saat masuk Google).'
      );
      return;
    }

    setSavingUser(true);

    try {
      const created = await createUser({
        nama_lengkap: waliNama.trim(),
        username: waliUsername.trim(),
        no_wa: waliWa.trim() || undefined,
        pin: cleanPin || undefined,
        role: 'wali_santri',
        santri_id: waliLinkSantriId ? Number(waliLinkSantriId) : undefined,
      });

      showToast({
        variant: 'success',
        title: 'Akun Wali Santri Dibuat',
        message: `Akun @${created.username} siap digunakan dengan PIN 6 angka / Google.`,
      });
      setWaliNama('');
      setWaliUsername('');
      setWaliWa('');
      setWaliPin('');
      setWaliLinkSantriId('');
      await loadAll();
    } catch (err) {
      setUserError(
        err instanceof Error ? err.message : 'Gagal membuat akun wali santri.'
      );
    } finally {
      setSavingUser(false);
    }
  }

  const kelasOptions =
    allKelasOptions.length > 0
      ? allKelasOptions
      : extractSortedKelasOptions(daftarSantri);
  const filteredSantri = filterSantriByKelasAndQuery(
    daftarSantri,
    kelasFilter,
    ''
  );

  const nameCounts = filteredSantri.reduce<Record<string, number>>((acc, s) => {
    const key = s.nama_santri.trim().toLowerCase();
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {});

  const totalPages = Math.max(1, Math.ceil(filteredSantri.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedSantri = filteredSantri.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  return (
    <div className="mx-auto max-w-7xl min-w-0 space-y-6">
      {loadError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-[#762F3B]/45 bg-[#FFFDF8] px-4 py-3 text-xs text-[#762F3B] dark:bg-[#2A1418] dark:text-[#E89AA6]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Tabel & Pencarian Santri */}
        <section className="luxury-card xl:col-span-7 min-w-0 overflow-hidden rounded-2xl self-start">
          <div className="border-b border-[#E5DCCB] p-4 sm:p-6 space-y-4 dark:border-[#C6A66B]/20">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#C6A66B]">
                  Buku Induk Santri
                </p>
                <h2 className="mt-0.5 text-base font-bold text-[#123D32] dark:text-[#FFFDF8]">
                  Daftar &amp; Pencarian Data Santri
                </h2>
                <p className="mt-0.5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                  Klik nama santri untuk melihat profil lengkap. Penonaktifan hanya mengubah status tanpa menghapus riwayat transaksi.
                </p>
              </div>
              <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                <span className="rounded-lg border border-[#E5DCCB] bg-[#F2ECE0] px-2.5 py-1 text-xs font-bold text-[#123D32] tabular-nums dark:border-[#C6A66B]/25 dark:bg-[#0B261F] dark:text-[#C6A66B]">
                  {filteredSantri.length} santri
                </span>
                <button
                  type="button"
                  onClick={() => {
                    resetSantriForm();
                    formCardRef.current?.scrollIntoView({
                      behavior: 'smooth',
                      block: 'nearest',
                    });
                    window.setTimeout(() => nisInputRef.current?.focus(), 180);
                  }}
                  className="luxury-btn-emerald inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Tambah Santri</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
              <select
                aria-label="Filter kelas santri"
                value={kelasFilter}
                onChange={(e) => {
                  setKelasFilter(e.target.value);
                  setPage(1);
                }}
                className="luxury-input w-full sm:w-44 px-3.5 py-2.5 text-xs font-semibold"
              >
                <option value="">Semua Kelas</option>
                {kelasOptions.map((kls) => (
                  <option key={kls} value={kls}>
                    {kls}
                  </option>
                ))}
              </select>

              <div className="relative flex-1 min-w-0">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#C6A66B]"
                  aria-hidden="true"
                />
                <label htmlFor="cari-santri" className="sr-only">
                  Cari nomor induk atau nama santri
                </label>
                <input
                  id="cari-santri"
                  type="text"
                  value={query}
                  onChange={(e) => {
                    const val = e.target.value;
                    setQuery(val);
                    setPage(1);
                    void loadAll(val, statusFilter);
                  }}
                  placeholder={
                    kelasFilter
                      ? `Cari santri di ${kelasFilter}...`
                      : 'Pilih kelas dahulu atau cari NIS, Nama Santri, Wali...'
                  }
                  className="luxury-input py-2.5 pl-9 pr-4 text-sm"
                />
              </div>

              <select
                aria-label="Filter status aktif santri"
                value={statusFilter}
                onChange={(e) => {
                  const next = e.target.value as '' | StatusAktifSantri;
                  setStatusFilter(next);
                  setPage(1);
                  void loadAll(query, next);
                }}
                className="luxury-input w-full sm:w-40 px-3.5 py-2.5 text-xs font-semibold"
              >
                <option value="">Semua Status</option>
                <option value="aktif">Aktif</option>
                <option value="lulus">Lulus</option>
                <option value="nonaktif">Nonaktif</option>
              </select>
            </div>
          </div>

          {/* Mobile Card View (< md) */}
          <div className="md:hidden divide-y divide-[#E5DCCB]/70 dark:divide-[#C6A66B]/15">
            {loading ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="luxury-skeleton h-24 rounded-xl" />
                ))}
              </div>
            ) : paginatedSantri.length === 0 ? (
              <EmptyState
                icon={Users}
                title="Tidak ada data santri yang sesuai"
                description="Ubah kata kunci pencarian atau tambahkan data santri baru melalui formulir di bawah."
              />
            ) : (
              paginatedSantri.map((s) => {
                const hasDuplicateName =
                  (nameCounts[s.nama_santri.trim().toLowerCase()] ?? 0) > 1;
                const validWa = isValidWhatsAppContact(s.no_wa_wali);

                return (
                  <div key={s.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <UserAvatar
                          name={s.nama_santri}
                          src={s.foto_santri}
                          seed={s.nomor_induk}
                          size="sm"
                          alt={`Foto ${s.nama_santri}`}
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-bold text-[#123D32] tabular-nums dark:text-[#C6A66B]">
                              {s.nomor_induk}
                            </span>
                            <span className="text-xs text-[#C6A66B]">·</span>
                            <span className="text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                              {s.kelas}
                            </span>
                            {hasDuplicateName && (
                              <span className="text-[11px] font-bold text-[#8C6D32] dark:text-[#C6A66B]">
                                · Nama sama
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => openSantriDetail(s.id)}
                            className="mt-1 text-left text-sm font-bold text-[#252822] hover:text-[#123D32] dark:text-[#FFFDF8] dark:hover:text-[#C6A66B]"
                          >
                            {s.nama_santri}
                          </button>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider capitalize ${
                          s.status_aktif === 'aktif'
                            ? 'border border-[#194B3C]/25 bg-[#194B3C]/10 text-[#123D32] dark:border-[#C6A66B]/30 dark:bg-[#194B3C]/50 dark:text-[#C6A66B]'
                            : 'border border-[#E5DCCB] bg-[#F2ECE0] text-[#5A5C52] dark:border-[#C6A66B]/20 dark:bg-[#0B261F] dark:text-[#C9C2B0]'
                        }`}
                      >
                        {s.status_aktif}
                      </span>
                    </div>

                    <div className="luxury-surface-soft rounded-xl px-3.5 py-2.5 text-xs space-y-1.5">
                      <p className="font-bold text-[#252822] dark:text-[#FFFDF8]">
                        Wali: {s.nama_wali}
                      </p>
                      <p
                        className={`text-[11px] tabular-nums break-all ${
                          validWa
                            ? 'text-[#5A5C52] dark:text-[#C9C2B0]'
                            : 'text-[#762F3B] font-bold dark:text-[#E89AA6]'
                        }`}
                      >
                        {s.no_wa_wali}
                        {s.wali_username
                          ? ` · @${s.wali_username}`
                          : ' · Belum ada akun'}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        {s.kode_verifikasi ? (
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard?.writeText(
                                s.kode_verifikasi!
                              );
                              showToast({
                                variant: 'success',
                                title: 'Kode Verifikasi Disalin',
                                message: `Kode ${s.kode_verifikasi} untuk ${s.nama_santri} siap dikirim ke wali.`,
                              });
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#C6A66B]/50 bg-[#FFFDF8] px-2.5 py-1 text-[11px] font-bold text-[#123D32] dark:bg-[#0B261F] dark:text-[#C6A66B]"
                          >
                            <KeyRound className="h-3 w-3 text-[#C6A66B]" />
                            <span className="tabular-nums">
                              {s.kode_verifikasi}
                            </span>
                            <Copy className="h-2.5 w-2.5 opacity-70" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={generatingCodeId === s.id}
                            onClick={() =>
                              void handleGenerateVerificationCode(s.id)
                            }
                            className="luxury-btn-outline inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold disabled:opacity-50"
                          >
                            <KeyRound className="h-3 w-3 text-[#C6A66B]" />
                            <span>
                              {generatingCodeId === s.id
                                ? 'Membuat...'
                                : 'Buat Kode Verifikasi'}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openSantriDetail(s.id)}
                        className="luxury-btn-outline inline-flex flex-1 items-center justify-center gap-1 rounded-xl px-2.5 py-2 text-xs font-semibold"
                      >
                        <Eye className="h-3.5 w-3.5 text-[#C6A66B]" />
                        <span>Profil</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => startEdit(s)}
                        className="luxury-btn-outline inline-flex flex-1 items-center justify-center gap-1 rounded-xl px-2.5 py-2 text-xs font-semibold"
                      >
                        <Edit3 className="h-3.5 w-3.5 text-[#C6A66B]" />
                        <span>Ubah</span>
                      </button>
                      {s.status_aktif === 'aktif' ? (
                        <button
                          type="button"
                          onClick={() =>
                            void handleChangeStatus(s.id, 'nonaktif')
                          }
                          className="luxury-btn-outline rounded-xl px-3 py-2 text-xs font-semibold text-[#762F3B] dark:text-[#E89AA6]"
                        >
                          Nonaktifkan
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleChangeStatus(s.id, 'aktif')}
                          className="luxury-btn-emerald rounded-xl px-3 py-2 text-xs font-semibold"
                        >
                          Aktifkan
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5DCCB] bg-[#F2ECE0]/80 text-[11px] font-bold uppercase tracking-wider text-[#123D32] dark:border-[#C6A66B]/20 dark:bg-[#0B261F] dark:text-[#C6A66B]">
                  <th className="px-5 py-3.5">No. Induk</th>
                  <th className="px-4 py-3.5">Santri &amp; Status</th>
                  <th className="px-4 py-3.5">Wali &amp; Akun Login</th>
                  <th className="px-5 py-3.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DCCB]/70 dark:divide-[#C6A66B]/15">
                {loading ? (
                  <TableRowsSkeleton rows={5} columns={4} />
                ) : paginatedSantri.length === 0 ? (
                  <tr>
                    <td colSpan={4}>
                      <EmptyState
                        icon={Users}
                        title="Tidak ada data santri yang sesuai"
                        description="Ubah kata kunci pencarian atau tambahkan data santri baru melalui formulir di samping."
                      />
                    </td>
                  </tr>
                ) : (
                  paginatedSantri.map((s) => {
                    const hasDuplicateName =
                      (nameCounts[s.nama_santri.trim().toLowerCase()] ?? 0) > 1;
                    const validWa = isValidWhatsAppContact(s.no_wa_wali);

                    return (
                      <tr
                        key={s.id}
                        className="hover:bg-[#F2ECE0]/45 transition-colors dark:hover:bg-[#16473A]/35"
                      >
                        <td className="px-5 py-3.5 text-xs font-bold text-[#123D32] tabular-nums dark:text-[#C6A66B]">
                          {s.nomor_induk}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-3">
                            <UserAvatar
                              name={s.nama_santri}
                              src={s.foto_santri}
                              seed={s.nomor_induk}
                              size="sm"
                              alt={`Foto ${s.nama_santri}`}
                            />
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => openSantriDetail(s.id)}
                                className="text-left font-bold text-[#252822] hover:text-[#123D32] hover:underline dark:text-[#FFFDF8] dark:hover:text-[#C6A66B]"
                              >
                                {s.nama_santri}
                              </button>
                              <p className="text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                                {s.kelas} ·{' '}
                                <span
                                  className={
                                    s.status_aktif === 'aktif'
                                      ? 'font-bold text-[#123D32] dark:text-[#C6A66B]'
                                      : 'text-[#5A5C52] dark:text-[#C9C2B0]'
                                  }
                                >
                                  {s.status_aktif}
                                </span>
                                {hasDuplicateName && (
                                  <span className="font-bold text-[#8C6D32] dark:text-[#C6A66B]">
                                    {' '}
                                    · Nama sama
                                  </span>
                                )}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-[#252822] dark:text-[#FFFDF8]">
                            {s.nama_wali}
                          </p>
                          <p
                            className={`text-xs tabular-nums ${
                              validWa
                                ? 'text-[#5A5C52] dark:text-[#C9C2B0]'
                                : 'text-[#762F3B] font-bold dark:text-[#E89AA6]'
                            }`}
                          >
                            {s.no_wa_wali}
                            {s.wali_username
                              ? ` · @${s.wali_username}`
                              : ' · Belum ada akun'}
                          </p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            {s.kode_verifikasi ? (
                              <button
                                type="button"
                                title="Salin kode verifikasi pondok"
                                onClick={() => {
                                  void navigator.clipboard?.writeText(
                                    s.kode_verifikasi!
                                  );
                                  showToast({
                                    variant: 'success',
                                    title: 'Kode Verifikasi Disalin',
                                    message: `Kode ${s.kode_verifikasi} (${s.nomor_induk}) disalin.`,
                                  });
                                }}
                                className="inline-flex items-center gap-1 rounded-md border border-[#C6A66B]/50 bg-[#F2ECE0] px-2 py-0.5 text-[11px] font-bold text-[#123D32] hover:border-[#C6A66B] dark:bg-[#0B261F] dark:text-[#C6A66B]"
                              >
                                <KeyRound className="h-2.5 w-2.5 text-[#C6A66B]" />
                                <span className="tabular-nums">
                                  {s.kode_verifikasi}
                                </span>
                                <Copy className="h-2.5 w-2.5 opacity-70" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={generatingCodeId === s.id}
                                onClick={() =>
                                  void handleGenerateVerificationCode(s.id)
                                }
                                className="luxury-btn-outline inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold disabled:opacity-50"
                              >
                                <KeyRound className="h-2.5 w-2.5 text-[#C6A66B]" />
                                <span>
                                  {generatingCodeId === s.id
                                    ? 'Membuat...'
                                    : 'Buat Kode'}
                                </span>
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-right space-x-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openSantriDetail(s.id)}
                            aria-label={`Detail ${s.nama_santri}`}
                            className="luxury-btn-outline inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                          >
                            <Eye className="h-3.5 w-3.5 text-[#C6A66B]" />
                            <span>Profil</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => startEdit(s)}
                            aria-label={`Ubah data ${s.nama_santri}`}
                            className="luxury-btn-outline inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                          >
                            <Edit3 className="h-3.5 w-3.5 text-[#C6A66B]" />
                            <span>Ubah</span>
                          </button>
                          {s.status_aktif === 'aktif' ? (
                            <button
                              type="button"
                              onClick={() =>
                                void handleChangeStatus(s.id, 'nonaktif')
                              }
                              className="luxury-btn-outline rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#762F3B] dark:text-[#E89AA6]"
                            >
                              Nonaktifkan
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                void handleChangeStatus(s.id, 'aktif')
                              }
                              className="luxury-btn-emerald rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                            >
                              Aktifkan
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <DataPagination
            page={currentPage}
            pageSize={PAGE_SIZE}
            totalItems={daftarSantri.length}
            onPageChange={setPage}
          />
        </section>

        {/* Kolom Kanan: Form Santri + Form Buat Akun Wali */}
        <div className="xl:col-span-5 min-w-0 space-y-6">
          <section
            ref={formCardRef}
            className="luxury-card min-w-0 rounded-2xl p-5 sm:p-6"
          >
            <div className="border-b border-[#E5DCCB] pb-4 dark:border-[#C6A66B]/20">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#C6A66B]">
                Formulir Induk
              </p>
              <h2 className="mt-0.5 text-base font-bold text-[#123D32] dark:text-[#FFFDF8]">
                {editingId
                  ? `Perbarui Data Santri (${nomorInduk})`
                  : 'Tambah Data Santri Baru'}
              </h2>
              <p className="mt-0.5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                Pastikan Nomor Induk unik untuk membedakan santri yang memiliki nama sama.
              </p>
            </div>

            <form onSubmit={handleSaveSantri} className="mt-4 space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-[#762F3B]/45 bg-[#FFFDF8] px-3.5 py-2.5 text-xs text-[#762F3B] dark:bg-[#2A1418] dark:text-[#E89AA6]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="luxury-surface-soft rounded-xl p-3.5">
                <p className="mb-2.5 text-xs font-bold text-[#123D32] dark:text-[#FFFDF8]">
                  Foto Profil Santri (Opsional)
                </p>
                <PhotoPickerField
                  name={namaSantri || 'Santri Baru'}
                  seed={nomorInduk || namaSantri || 'santri'}
                  currentPhoto={currentFotoSantri}
                  stagedPhoto={stagedFotoSantri}
                  hasUnsavedPhotoChange={stagedFotoSantri !== undefined}
                  onStagePhoto={(next, file) => {
                    setStagedFotoSantri(next);
                    setStagedFotoFile(file ?? null);
                  }}
                  entityLabel="Foto Santri"
                  entityType="santri"
                  entityId={editingId ?? 0}
                  compact
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="s-nis"
                    className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
                  >
                    Nomor Induk (Unik)
                  </label>
                  <input
                    ref={nisInputRef}
                    id="s-nis"
                    type="text"
                    value={nomorInduk}
                    onChange={(e) => setNomorInduk(e.target.value)}
                    placeholder="20260301"
                    className="luxury-input px-3.5 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor="s-kelas"
                    className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
                  >
                    Kelas
                  </label>
                  <input
                    id="s-kelas"
                    type="text"
                    value={kelas}
                    onChange={(e) => setKelas(e.target.value)}
                    placeholder="3 KMI A"
                    className="luxury-input px-3.5 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="s-nama"
                  className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
                >
                  Nama Lengkap Santri
                </label>
                <input
                  id="s-nama"
                  type="text"
                  value={namaSantri}
                  onChange={(e) => setNamaSantri(e.target.value)}
                  placeholder="Ahmad Fauzan"
                  className="luxury-input px-3.5 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="s-wali"
                    className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
                  >
                    Nama Wali Santri
                  </label>
                  <input
                    id="s-wali"
                    type="text"
                    value={namaWali}
                    onChange={(e) => setNamaWali(e.target.value)}
                    placeholder="Bpk. Hendra Kusuma"
                    className="luxury-input px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="s-wa"
                    className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
                  >
                    No. WhatsApp Wali
                  </label>
                  <input
                    id="s-wa"
                    type="text"
                    value={noWaWali}
                    onChange={(e) => setNoWaWali(e.target.value)}
                    placeholder="081234567890"
                    className="luxury-input px-3.5 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="s-akun"
                    className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
                  >
                    Tautkan Akun Wali (Opsional)
                  </label>
                  <select
                    id="s-akun"
                    value={waliUserId}
                    onChange={(e) => setWaliUserId(e.target.value)}
                    className="luxury-input px-3 py-2 text-xs font-medium"
                  >
                    <option value="">— Belum ditautkan —</option>
                    {daftarWaliUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.nama_lengkap} (@{u.username})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="s-status"
                    className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
                  >
                    Status Santri
                  </label>
                  <select
                    id="s-status"
                    value={statusAktif}
                    onChange={(e) =>
                      setStatusAktif(e.target.value as StatusAktifSantri)
                    }
                    className="luxury-input px-3 py-2 text-xs font-medium"
                  >
                    <option value="aktif">Aktif</option>
                    <option value="lulus">Lulus</option>
                    <option value="nonaktif">Nonaktif</option>
                  </select>
                </div>
              </div>

              {editingId && (
                <div className="luxury-surface-soft rounded-xl border-[#C6A66B]/45 p-3.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-[#123D32] dark:text-[#FFFDF8]">
                        Kode Verifikasi Pondok (Pendaftaran Mandiri Wali)
                      </p>
                      <p className="text-[11px] text-[#5A5C52] dark:text-[#C9C2B0]">
                        Berikan kode ini hanya kepada orang tua/wali resmi agar dapat menautkan akunnya.
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {editingKodeVerifikasi && (
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(
                              editingKodeVerifikasi
                            );
                            showToast({
                              variant: 'success',
                              title: 'Kode Verifikasi Disalin',
                              message: `Kode ${editingKodeVerifikasi} berhasil disalin.`,
                            });
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#C6A66B]/50 bg-[#FFFDF8] px-2.5 py-1 text-xs font-bold text-[#123D32] tabular-nums dark:bg-[#0B261F] dark:text-[#C6A66B]"
                        >
                          <span>{editingKodeVerifikasi}</span>
                          <Copy className="h-3 w-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={generatingCodeId === editingId}
                        onClick={() =>
                          void handleGenerateVerificationCode(editingId)
                        }
                        className="luxury-btn-emerald inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`h-3 w-3 ${generatingCodeId === editingId ? 'animate-spin' : ''}`}
                        />
                        <span>
                          {editingKodeVerifikasi ? 'Perbarui Kode' : 'Buat Kode'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={savingSantri}
                  className="luxury-btn-emerald inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  <span>
                    {savingSantri
                      ? 'Menyimpan...'
                      : editingId
                        ? 'Simpan Perubahan'
                        : 'Simpan Data Santri'}
                  </span>
                </button>
                {editingId && (
                  <button
                    type="button"
                    onClick={resetSantriForm}
                    className="luxury-btn-outline rounded-xl px-4 py-2.5 text-sm font-semibold"
                  >
                    Batal
                  </button>
                )}
              </div>
            </form>
          </section>

          {/* Buat Akun Wali Santri */}
          <section className="luxury-card min-w-0 rounded-2xl p-5 sm:p-6">
            <div className="flex items-center gap-2.5 border-b border-[#E5DCCB] pb-3.5 dark:border-[#C6A66B]/20">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#C6A66B]/45 bg-[#123D32] text-[#C6A66B]">
                <UserPlus className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[#123D32] dark:text-[#FFFDF8]">
                  Buat Akun Login Wali Santri
                </h2>
                <p className="text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                  Wali hanya dapat melihat data santri yang ditautkan ke akunnya.
                </p>
              </div>
            </div>

            <form onSubmit={handleCreateWaliUser} className="mt-4 space-y-3.5">
              {userError && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#762F3B]/45 bg-[#FFFDF8] px-3.5 py-2 text-xs text-[#762F3B] dark:bg-[#2A1418] dark:text-[#E89AA6]"
                >
                  {userError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="u-nama"
                    className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
                  >
                    Nama Wali
                  </label>
                  <input
                    id="u-nama"
                    type="text"
                    value={waliNama}
                    onChange={(e) => setWaliNama(e.target.value)}
                    placeholder="Bpk. Hendra"
                    className="luxury-input px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label
                    htmlFor="u-user"
                    className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
                  >
                    Username Wali
                  </label>
                  <input
                    id="u-user"
                    type="text"
                    value={waliUsername}
                    onChange={(e) => setWaliUsername(e.target.value)}
                    placeholder="wali.hendra"
                    className="luxury-input px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="u-wa"
                    className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
                  >
                    No. WA Wali
                  </label>
                  <input
                    id="u-wa"
                    type="text"
                    value={waliWa}
                    onChange={(e) => setWaliWa(e.target.value)}
                    placeholder="081234567890"
                    className="luxury-input px-3 py-2 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor="u-pin"
                    className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
                  >
                    PIN Awal 6 Angka (Opsional)
                  </label>
                  <input
                    id="u-pin"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={waliPin}
                    onChange={(e) =>
                      setWaliPin(e.target.value.replace(/\D/g, '').slice(0, 6))
                    }
                    placeholder="123456 (kosongkan jika Google)"
                    className="luxury-input px-3 py-2 text-xs font-bold tracking-[0.2em] tabular-nums"
                  />
                </div>
              </div>

              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#C6A66B] mb-2">
                  Langsung Tautkan ke Santri (Opsional)
                </p>
                <SantriClassSelector
                  idPrefix="u"
                  santriList={daftarSantri}
                  value={waliLinkSantriId}
                  onChange={setWaliLinkSantriId}
                  layout="stack"
                  optionalEmptyLabel="— Belum ditautkan —"
                  kelasLabel="1. Pilih Kelas Santri (Opsional)"
                  santriLabel="2. Pilih Santri"
                />
              </div>

              <button
                type="submit"
                disabled={savingUser}
                className="luxury-btn-outline w-full rounded-xl border-[#123D32]/35 px-4 py-2.5 text-xs font-bold text-[#123D32] disabled:opacity-50 dark:border-[#C6A66B]/40 dark:text-[#C6A66B]"
              >
                {savingUser ? 'Membuat Akun...' : 'Buat Akun Wali Santri'}
              </button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
