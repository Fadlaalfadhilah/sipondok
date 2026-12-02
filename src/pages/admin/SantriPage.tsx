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
import { isValidWhatsAppContact } from '../../utils/sipondokLogic';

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
  const [editingKodeVerifikasi, setEditingKodeVerifikasi] = useState<string | null>(null);
  const [generatingCodeId, setGeneratingCodeId] = useState<number | null>(null);

  // Form Buat Akun Wali
  const [waliNama, setWaliNama] = useState('');
  const [waliUsername, setWaliUsername] = useState('');
  const [waliWa, setWaliWa] = useState('');
  const [waliPassword, setWaliPassword] = useState('');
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
    setSavingUser(true);

    try {
      const created = await createUser({
        nama_lengkap: waliNama.trim(),
        username: waliUsername.trim(),
        no_wa: waliWa.trim() || undefined,
        password: waliPassword,
        role: 'wali_santri',
        santri_id: waliLinkSantriId ? Number(waliLinkSantriId) : undefined,
      });

      showToast({
        variant: 'success',
        title: 'Akun Wali Santri Dibuat',
        message: `Akun @${created.username} siap digunakan untuk login.`,
      });
      setWaliNama('');
      setWaliUsername('');
      setWaliWa('');
      setWaliPassword('');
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

  const nameCounts = daftarSantri.reduce<Record<string, number>>((acc, s) => {
    const key = s.nama_santri.trim().toLowerCase();
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {});

  const totalPages = Math.max(1, Math.ceil(daftarSantri.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedSantri = daftarSantri.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  return (
    <div className="space-y-6">
      {loadError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Tabel & Pencarian Santri */}
        <section className="xl:col-span-7 min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white self-start dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-200 p-4 sm:p-5 space-y-3 dark:border-slate-800">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Daftar &amp; Pencarian Data Santri
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Klik nama santri untuk melihat profil lengkap. Penonaktifan hanya mengubah status tanpa menghapus riwayat transaksi.
                </p>
              </div>
              <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                  {daftarSantri.length} santri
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
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 sm:py-1.5 text-xs font-medium text-white hover:bg-emerald-800 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Tambah Santri</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1 min-w-0">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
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
                  placeholder="Cari Nomor Induk, Nama Santri, atau Nama Wali..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-2.5 pl-9 pr-4 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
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
                className="w-full sm:w-auto rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <option value="">Semua Status</option>
                <option value="aktif">Aktif</option>
                <option value="lulus">Lulus</option>
                <option value="nonaktif">Nonaktif</option>
              </select>
            </div>
          </div>

          {/* Mobile Card View (< md) */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
            {loading ? (
              <div className="p-4 space-y-3 animate-pulse">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-24 rounded-lg bg-slate-100 dark:bg-slate-800"
                  />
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
                            <span className="font-mono text-xs font-semibold text-emerald-800 tabular-nums dark:text-emerald-400">
                              {s.nomor_induk}
                            </span>
                            <span className="text-xs text-slate-400">·</span>
                            <span className="text-xs text-slate-600 dark:text-slate-400">
                              {s.kelas}
                            </span>
                            {hasDuplicateName && (
                              <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                                · Nama sama
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => openSantriDetail(s.id)}
                            className="mt-1 text-left text-sm font-semibold text-slate-900 hover:text-emerald-700 dark:text-slate-100 dark:hover:text-emerald-400"
                          >
                            {s.nama_santri}
                          </button>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-medium capitalize ${
                          s.status_aktif === 'aktif'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {s.status_aktif}
                      </span>
                    </div>

                    <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800/50 space-y-1">
                      <p className="font-medium text-slate-800 dark:text-slate-200">
                        Wali: {s.nama_wali}
                      </p>
                      <p
                        className={`font-mono text-[11px] tabular-nums break-all ${
                          validWa
                            ? 'text-slate-500 dark:text-slate-400'
                            : 'text-rose-700 font-medium dark:text-rose-400'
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
                              void navigator.clipboard?.writeText(s.kode_verifikasi!);
                              showToast({
                                variant: 'success',
                                title: 'Kode Verifikasi Disalin',
                                message: `Kode ${s.kode_verifikasi} untuk ${s.nama_santri} siap dikirim ke wali.`,
                              });
                            }}
                            className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-800 dark:border-emerald-800/60 dark:bg-slate-900 dark:text-emerald-300"
                          >
                            <KeyRound className="h-3 w-3" />
                            <span>{s.kode_verifikasi}</span>
                            <Copy className="h-2.5 w-2.5 opacity-70" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={generatingCodeId === s.id}
                            onClick={() => void handleGenerateVerificationCode(s.id)}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                          >
                            <KeyRound className="h-3 w-3" />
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
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-slate-200 px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Profil</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => startEdit(s)}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-slate-200 px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Ubah</span>
                      </button>
                      {s.status_aktif === 'aktif' ? (
                        <button
                          type="button"
                          onClick={() => void handleChangeStatus(s.id, 'nonaktif')}
                          className="rounded-md border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          Nonaktifkan
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleChangeStatus(s.id, 'aktif')}
                          className="rounded-md border border-emerald-200 px-3 py-2 text-xs font-medium text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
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
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                  <th className="px-5 py-3">No. Induk</th>
                  <th className="px-4 py-3">Santri &amp; Status</th>
                  <th className="px-4 py-3">Wali &amp; Akun Login</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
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
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-5 py-3 font-mono text-xs font-semibold text-emerald-800 tabular-nums dark:text-emerald-400">
                          {s.nomor_induk}
                        </td>
                        <td className="px-4 py-3">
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
                                className="text-left font-medium text-slate-900 hover:text-emerald-700 hover:underline dark:text-slate-100 dark:hover:text-emerald-400"
                              >
                                {s.nama_santri}
                              </button>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {s.kelas} ·{' '}
                                <span
                                  className={
                                    s.status_aktif === 'aktif'
                                      ? 'text-emerald-700 font-medium dark:text-emerald-400'
                                      : 'text-slate-500 dark:text-slate-400'
                                  }
                                >
                                  {s.status_aktif}
                                </span>
                                {hasDuplicateName && (
                                  <span className="text-amber-700 dark:text-amber-400">
                                    {' '}
                                    · Nama sama
                                  </span>
                                )}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-slate-800 dark:text-slate-200">
                            {s.nama_wali}
                          </p>
                          <p
                            className={`font-mono text-xs tabular-nums ${
                              validWa
                                ? 'text-slate-500 dark:text-slate-400'
                                : 'text-rose-700 font-medium dark:text-rose-400'
                            }`}
                          >
                            {s.no_wa_wali}
                            {s.wali_username
                              ? ` · @${s.wali_username}`
                              : ' · Belum ada akun'}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            {s.kode_verifikasi ? (
                              <button
                                type="button"
                                title="Salin kode verifikasi pondok"
                                onClick={() => {
                                  void navigator.clipboard?.writeText(s.kode_verifikasi!);
                                  showToast({
                                    variant: 'success',
                                    title: 'Kode Verifikasi Disalin',
                                    message: `Kode ${s.kode_verifikasi} (${s.nomor_induk}) disalin.`,
                                  });
                                }}
                                className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50/70 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300"
                              >
                                <KeyRound className="h-2.5 w-2.5" />
                                <span>{s.kode_verifikasi}</span>
                                <Copy className="h-2.5 w-2.5 opacity-70" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={generatingCodeId === s.id}
                                onClick={() => void handleGenerateVerificationCode(s.id)}
                                className="inline-flex items-center gap-1 rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                              >
                                <KeyRound className="h-2.5 w-2.5" />
                                <span>
                                  {generatingCodeId === s.id
                                    ? 'Membuat...'
                                    : 'Buat Kode'}
                                </span>
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="px-5 py-3 text-right space-x-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openSantriDetail(s.id)}
                            aria-label={`Detail ${s.nama_santri}`}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Profil</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => startEdit(s)}
                            aria-label={`Ubah data ${s.nama_santri}`}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Ubah</span>
                          </button>
                          {s.status_aktif === 'aktif' ? (
                            <button
                              type="button"
                              onClick={() =>
                                void handleChangeStatus(s.id, 'nonaktif')
                              }
                              className="rounded-md border border-slate-200 px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                              Nonaktifkan
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                void handleChangeStatus(s.id, 'aktif')
                              }
                              className="rounded-md border border-emerald-200 px-2 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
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
            className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="border-b border-slate-200 pb-4 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {editingId
                  ? `Perbarui Data Santri (${nomorInduk})`
                  : 'Tambah Data Santri Baru'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Pastikan Nomor Induk unik untuk membedakan santri yang memiliki nama sama.
              </p>
            </div>

            <form onSubmit={handleSaveSantri} className="mt-4 space-y-3.5">
              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                <p className="mb-2.5 text-xs font-medium text-slate-700 dark:text-slate-300">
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
                    className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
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
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="s-kelas"
                    className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                  >
                    Kelas
                  </label>
                  <input
                    id="s-kelas"
                    type="text"
                    value={kelas}
                    onChange={(e) => setKelas(e.target.value)}
                    placeholder="3 KMI A"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="s-nama"
                  className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                >
                  Nama Lengkap Santri
                </label>
                <input
                  id="s-nama"
                  type="text"
                  value={namaSantri}
                  onChange={(e) => setNamaSantri(e.target.value)}
                  placeholder="Ahmad Fauzan"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="s-wali"
                    className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                  >
                    Nama Wali Santri
                  </label>
                  <input
                    id="s-wali"
                    type="text"
                    value={namaWali}
                    onChange={(e) => setNamaWali(e.target.value)}
                    placeholder="Bpk. Hendra Kusuma"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="s-wa"
                    className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                  >
                    No. WhatsApp Wali
                  </label>
                  <input
                    id="s-wa"
                    type="text"
                    value={noWaWali}
                    onChange={(e) => setNoWaWali(e.target.value)}
                    placeholder="081234567890"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="s-akun"
                    className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                  >
                    Tautkan Akun Wali (Opsional)
                  </label>
                  <select
                    id="s-akun"
                    value={waliUserId}
                    onChange={(e) => setWaliUserId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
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
                    className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                  >
                    Status Santri
                  </label>
                  <select
                    id="s-status"
                    value={statusAktif}
                    onChange={(e) =>
                      setStatusAktif(e.target.value as StatusAktifSantri)
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="aktif">Aktif</option>
                    <option value="lulus">Lulus</option>
                    <option value="nonaktif">Nonaktif</option>
                  </select>
                </div>
              </div>

              {editingId && (
                <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3.5 text-xs dark:border-emerald-800/50 dark:bg-emerald-950/20">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        Kode Verifikasi Pondok (Pendaftaran Mandiri Wali)
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Berikan kode ini hanya kepada orang tua/wali resmi agar dapat menautkan akunnya.
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {editingKodeVerifikasi && (
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(editingKodeVerifikasi);
                            showToast({
                              variant: 'success',
                              title: 'Kode Disalin',
                              message: `Kode ${editingKodeVerifikasi} berhasil disalin.`,
                            });
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-white px-2.5 py-1 font-mono text-xs font-bold text-emerald-800 dark:border-emerald-700 dark:bg-slate-900 dark:text-emerald-300"
                        >
                          <span>{editingKodeVerifikasi}</span>
                          <Copy className="h-3 w-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={generatingCodeId === editingId}
                        onClick={() => void handleGenerateVerificationCode(editingId)}
                        className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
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
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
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
                    className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Batal
                  </button>
                )}
              </div>
            </form>
          </section>

          {/* Buat Akun Wali Santri */}
          <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
              <UserPlus className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Buat Akun Login Wali Santri
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Wali hanya dapat melihat data santri yang ditautkan ke akunnya.
                </p>
              </div>
            </div>

            <form onSubmit={handleCreateWaliUser} className="mt-4 space-y-3">
              {userError && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  {userError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="u-nama"
                    className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                  >
                    Nama Wali
                  </label>
                  <input
                    id="u-nama"
                    type="text"
                    value={waliNama}
                    onChange={(e) => setWaliNama(e.target.value)}
                    placeholder="Bpk. Hendra"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="u-user"
                    className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                  >
                    Username Wali
                  </label>
                  <input
                    id="u-user"
                    type="text"
                    value={waliUsername}
                    onChange={(e) => setWaliUsername(e.target.value)}
                    placeholder="wali.hendra"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="u-wa"
                    className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                  >
                    No. WA Wali
                  </label>
                  <input
                    id="u-wa"
                    type="text"
                    value={waliWa}
                    onChange={(e) => setWaliWa(e.target.value)}
                    placeholder="081234567890"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="u-pass"
                    className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                  >
                    Password (min. 6 karakter)
                  </label>
                  <input
                    id="u-pass"
                    type="password"
                    value={waliPassword}
                    onChange={(e) => setWaliPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="u-santri"
                  className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
                >
                  Langsung Tautkan ke Santri (Opsional)
                </label>
                <select
                  id="u-santri"
                  value={waliLinkSantriId}
                  onChange={(e) => setWaliLinkSantriId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="">— Pilih santri —</option>
                  {daftarSantri.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nomor_induk} — {s.nama_santri} ({s.kelas})
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                disabled={savingUser}
                className="w-full rounded-lg border border-emerald-700 bg-white px-4 py-2 text-xs font-medium text-emerald-800 hover:bg-emerald-50 disabled:opacity-50 dark:border-emerald-700 dark:bg-slate-900 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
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
