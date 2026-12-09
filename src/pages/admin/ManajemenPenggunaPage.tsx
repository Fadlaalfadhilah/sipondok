import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  KeyRound,
  Search,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { EmptyState } from '../../components/ui/EmptyState';
import { TableRowsSkeleton } from '../../components/ui/LoadingSkeleton';
import { ModalDrawer } from '../../components/ui/ModalDrawer';
import { SantriClassSelector } from '../../components/ui/SantriClassSelector';
import { useToast } from '../../components/ui/ToastProvider';
import { useSipondokData } from '../../context/SipondokDataContext';
import { supabase } from '../../lib/supabase';
import { supabaseServerApi } from '../../services/supabaseApi';
import type { AuthUser, DbUserRole, SantriRow } from '../../types/sipondok';
import {
  formatTanggalIndonesia,
  isValidSixDigitPin,
} from '../../utils/sipondokLogic';

type UserItem = AuthUser & { created_at: string };

export function ManajemenPenggunaPage() {
  const { listUsers, createUser, listSantri } = useSipondokData();
  const { showToast } = useToast();

  const [users, setUsers] = useState<UserItem[]>([]);
  const [santriList, setSantriList] = useState<SantriRow[]>([]);
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'semua' | DbUserRole>('semua');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [namaLengkap, setNamaLengkap] = useState('');
  const [username, setUsername] = useState('');
  const [noWa, setNoWa] = useState('');
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [role, setRole] = useState<DbUserRole>('wali_santri');
  const [santriId, setSantriId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [resettingPinId, setResettingPinId] = useState<string | null>(null);

  async function loadAll() {
    setLoading(true);
    setErrorMsg('');
    try {
      const [userRows, santriRows] = await Promise.all([
        listUsers(),
        listSantri(),
      ]);
      setUsers(userRows);
      setSantriList(santriRows);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memuat daftar pengguna.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      const matchRole = roleFilter === 'semua' || u.role === roleFilter;
      const matchQ =
        !q ||
        u.nama_lengkap.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        (u.no_wa ?? '').toLowerCase().includes(q);
      return matchRole && matchQ;
    });
  }, [users, query, roleFilter]);

  function openCreateModal() {
    setNamaLengkap('');
    setUsername('');
    setNoWa('');
    setPassword('');
    setPin('');
    setRole('wali_santri');
    setSantriId('');
    setFormError('');
    setModalOpen(true);
  }

  async function handleCreateUser(e: FormEvent) {
    e.preventDefault();
    setFormError('');
    if (!namaLengkap.trim() || !username.trim()) {
      setFormError('Nama lengkap dan username wajib diisi.');
      return;
    }

    const cleanPin = pin.replace(/\D/g, '').slice(0, 6);
    if (role === 'admin' && password.length < 6) {
      setFormError('Password Staf Admin minimal 6 karakter.');
      return;
    }
    if (role === 'wali_santri' && cleanPin.length > 0 && !isValidSixDigitPin(cleanPin)) {
      setFormError(
        'PIN awal Wali Santri harus tepat 6 digit angka (atau kosongkan agar Wali membuat PIN sendiri saat pertama masuk Google).'
      );
      return;
    }

    setSubmitting(true);
    try {
      const created = await createUser({
        nama_lengkap: namaLengkap.trim(),
        username: username.trim().toLowerCase(),
        no_wa: noWa.trim() || undefined,
        password: role === 'admin' ? password : undefined,
        pin: role === 'wali_santri' && cleanPin ? cleanPin : undefined,
        role,
        santri_id:
          role === 'wali_santri' && santriId ? Number(santriId) : undefined,
      });
      showToast({
        variant: 'success',
        title: 'Akun Pengguna Ditambahkan',
        message: `${created.nama_lengkap} (@${created.username}) siap digunakan.`,
      });
      setModalOpen(false);
      await loadAll();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal membuat akun pengguna.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetWaliPin(targetUser: UserItem) {
    if (!supabase || targetUser.role !== 'wali_santri') return;
    setResettingPinId(targetUser.id);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error('Sesi Admin tidak valid. Silakan masuk ulang.');
      }

      const res = await supabaseServerApi.adminResetWaliPin(
        session.access_token,
        targetUser.id
      );
      showToast({
        variant: 'success',
        title: 'PIN Wali Direset',
        message:
          res.message ||
          `PIN akun ${targetUser.nama_lengkap} direset. Wali wajib membuat PIN baru saat login berikutnya.`,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal Reset PIN',
        message:
          err instanceof Error
            ? err.message
            : 'Tidak dapat mereset PIN akun wali santri.',
      });
    } finally {
      setResettingPinId(null);
    }
  }

  return (
    <div className="mx-auto max-w-7xl min-w-0 space-y-6">
      {/* Toolbar */}
      <div className="luxury-card flex flex-col gap-3 rounded-2xl p-4 sm:p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-1 flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative w-full sm:flex-1 sm:min-w-[200px] sm:max-w-sm">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#C6A66B]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama, username, atau no. WA..."
              className="luxury-input py-2 pl-9 pr-3 text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#E5DCCB] bg-[#F2ECE0] p-1 sm:inline-flex dark:border-[#C6A66B]/20 dark:bg-[#0B261F]">
            {(
              [
                { id: 'semua', label: 'Semua' },
                { id: 'admin', label: 'Admin Pondok' },
                { id: 'wali_santri', label: 'Wali Santri' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRoleFilter(opt.id)}
                className={`flex-1 sm:flex-initial rounded-lg px-2.5 py-1.5 sm:py-1 text-xs font-bold transition-colors whitespace-nowrap ${
                  roleFilter === opt.id
                    ? 'bg-[#123D32] text-[#FFFDF8] shadow-xs dark:bg-[#194B3C] dark:text-[#C6A66B]'
                    : 'text-[#5A5C52] hover:text-[#123D32] dark:text-[#C9C2B0] dark:hover:text-[#FFFDF8]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="luxury-btn-emerald inline-flex w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold whitespace-nowrap shrink-0"
        >
          <UserPlus className="h-4 w-4" />
          <span>Tambah Pengguna</span>
        </button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-[#762F3B]/45 bg-[#FFFDF8] px-4 py-3 text-xs text-[#762F3B] dark:bg-[#2A1418] dark:text-[#E89AA6]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Daftar Pengguna */}
      <section className="luxury-card min-w-0 overflow-hidden rounded-2xl">
        <div className="border-b border-[#E5DCCB] px-4 py-4 sm:px-6 dark:border-[#C6A66B]/20">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#C6A66B]">
            Kontrol Akses Portal
          </p>
          <h2 className="mt-0.5 text-base font-bold text-[#123D32] dark:text-[#FFFDF8]">
            Daftar Akun Terdaftar ({filtered.length})
          </h2>
          <p className="mt-0.5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
            Hak akses dibedakan antara Staf Administrasi dan Wali Santri.
          </p>
        </div>

        {/* Mobile Card View */}
        <div className="divide-y divide-[#E5DCCB]/70 md:hidden dark:divide-[#C6A66B]/15">
          {loading ? (
            <div className="space-y-3 p-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="luxury-skeleton h-20 rounded-xl" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={Users}
              title="Pengguna tidak ditemukan"
              description="Tambahkan akun baru atau ubah kata kunci pencarian."
              actionLabel="Tambah Pengguna"
              onAction={openCreateModal}
            />
          ) : (
            filtered.map((u) => {
              const anak = santriList.filter((s) => s.wali_user_id === u.id);
              return (
                <div key={u.id} className="space-y-2 p-4 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-[#252822] dark:text-[#FFFDF8]">
                        {u.nama_lengkap}
                      </p>
                      <p className="text-[#123D32] dark:text-[#C6A66B]">
                        @{u.username}
                      </p>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 font-bold ${
                        u.role === 'admin'
                          ? 'text-[#8C6D32] dark:text-[#C6A66B]'
                          : 'text-[#123D32] dark:text-[#D5EFE4]'
                      }`}
                    >
                      {u.role === 'admin' ? (
                        <ShieldCheck className="h-3.5 w-3.5" />
                      ) : (
                        <UserCheck className="h-3.5 w-3.5" />
                      )}
                      {u.role === 'admin' ? 'Admin Pondok' : 'Wali Santri'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[#5A5C52] dark:text-[#C9C2B0]">
                    <span className="tabular-nums">WA: {u.no_wa || '-'}</span>
                    <span className="tabular-nums">
                      {formatTanggalIndonesia(u.created_at.slice(0, 10))}
                    </span>
                  </div>
                  <p className="text-[#252822] dark:text-[#E5DCCB]">
                    Santri:{' '}
                    {u.role === 'admin'
                      ? 'Seluruh Santri'
                      : anak.length > 0
                        ? anak.map((a) => a.nama_santri).join(', ')
                        : 'Belum ditautkan'}
                  </p>
                  {u.role === 'wali_santri' && (
                    <div className="pt-1">
                      <button
                        type="button"
                        disabled={resettingPinId === u.id}
                        onClick={() => void handleResetWaliPin(u)}
                        className="luxury-btn-outline inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-bold disabled:opacity-50"
                      >
                        <KeyRound className="h-3.5 w-3.5 text-[#C6A66B]" />
                        <span>
                          {resettingPinId === u.id
                            ? 'Mereset PIN...'
                            : 'Reset PIN Wali'}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table View */}
        <div className="hidden md:block w-full overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#E5DCCB] bg-[#F2ECE0]/80 text-[11px] font-bold uppercase tracking-wider text-[#123D32] dark:border-[#C6A66B]/20 dark:bg-[#0B261F] dark:text-[#C6A66B]">
                <th className="px-5 py-3.5">Nama Lengkap</th>
                <th className="px-4 py-3.5">Username</th>
                <th className="px-4 py-3.5">Peran</th>
                <th className="px-4 py-3.5">WhatsApp</th>
                <th className="px-5 py-3.5">Santri Tertaut</th>
                <th className="px-5 py-3.5">Terdaftar</th>
                <th className="px-4 py-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5DCCB]/70 dark:divide-[#C6A66B]/15">
              {loading ? (
                <TableRowsSkeleton rows={5} columns={7} />
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7}>
                    <EmptyState
                      icon={Users}
                      title="Pengguna tidak ditemukan"
                      description="Tambahkan akun baru atau ubah kata kunci pencarian."
                      actionLabel="Tambah Pengguna"
                      onAction={openCreateModal}
                    />
                  </td>
                </tr>
              ) : (
                filtered.map((u) => {
                  const anak = santriList.filter((s) => s.wali_user_id === u.id);
                  return (
                    <tr
                      key={u.id}
                      className="hover:bg-[#F2ECE0]/45 transition-colors dark:hover:bg-[#16473A]/35"
                    >
                      <td className="px-5 py-3.5 text-xs font-bold text-[#252822] dark:text-[#FFFDF8]">
                        {u.nama_lengkap}
                      </td>
                      <td className="px-4 py-3.5 text-xs font-semibold text-[#123D32] dark:text-[#C6A66B]">
                        @{u.username}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-bold ${
                            u.role === 'admin'
                              ? 'text-[#8C6D32] dark:text-[#C6A66B]'
                              : 'text-[#123D32] dark:text-[#D5EFE4]'
                          }`}
                        >
                          {u.role === 'admin' ? (
                            <ShieldCheck className="h-3.5 w-3.5" />
                          ) : (
                            <UserCheck className="h-3.5 w-3.5" />
                          )}
                          {u.role === 'admin' ? 'Admin Pondok' : 'Wali Santri'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#5A5C52] tabular-nums dark:text-[#C9C2B0]">
                        {u.no_wa || '-'}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[#252822] dark:text-[#E5DCCB]">
                        {u.role === 'admin'
                          ? 'Seluruh Santri'
                          : anak.length > 0
                            ? anak.map((a) => a.nama_santri).join(', ')
                            : 'Belum ditautkan'}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[#5A5C52] tabular-nums whitespace-nowrap dark:text-[#C9C2B0]">
                        {formatTanggalIndonesia(u.created_at.slice(0, 10))}
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        {u.role === 'wali_santri' ? (
                          <button
                            type="button"
                            disabled={resettingPinId === u.id}
                            onClick={() => void handleResetWaliPin(u)}
                            className="luxury-btn-outline inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold disabled:opacity-50"
                          >
                            <KeyRound className="h-3 w-3 text-[#C6A66B]" />
                            <span>
                              {resettingPinId === u.id
                                ? 'Mereset...'
                                : 'Reset PIN'}
                            </span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-[#5A5C52] dark:text-[#C9C2B0]">
                            —
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modal Tambah Pengguna */}
      <ModalDrawer
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Tambah Akun Pengguna"
        subtitle="Daftarkan akun staf administrasi atau akun portal wali santri."
        variant="modal"
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          {formError && (
            <p
              role="alert"
              className="rounded-xl border border-[#762F3B]/45 bg-[#FFFDF8] px-3.5 py-2 text-xs text-[#762F3B] dark:bg-[#2A1418] dark:text-[#E89AA6]"
            >
              {formError}
            </p>
          )}

          <div>
            <label
              htmlFor="user-role"
              className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
            >
              Peran Akun
            </label>
            <select
              id="user-role"
              value={role}
              onChange={(e) => setRole(e.target.value as DbUserRole)}
              className="luxury-input px-3.5 py-2 text-sm"
            >
              <option value="wali_santri">
                Wali Santri (Akses Lihat Data Putra)
              </option>
              <option value="admin">Admin Pondok (Staf Administrasi)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="user-nama"
              className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
            >
              Nama Lengkap
            </label>
            <input
              id="user-nama"
              type="text"
              value={namaLengkap}
              onChange={(e) => setNamaLengkap(e.target.value)}
              placeholder="Contoh: Bpk. Ahmad Dahlan"
              className="luxury-input px-3.5 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="user-username"
                className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
              >
                Username
              </label>
              <input
                id="user-username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="contoh: wali.ahmad"
                className="luxury-input px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="user-wa"
                className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
              >
                No. WhatsApp (Opsional)
              </label>
              <input
                id="user-wa"
                type="text"
                value={noWa}
                onChange={(e) => setNoWa(e.target.value)}
                placeholder="081234567890"
                className="luxury-input px-3.5 py-2 text-sm tabular-nums"
              />
            </div>
          </div>

          {role === 'admin' ? (
            <div>
              <label
                htmlFor="user-password"
                className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
              >
                Password Staf Admin (minimal 6 karakter)
              </label>
              <input
                id="user-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password awal admin"
                className="luxury-input px-3.5 py-2 text-sm"
              />
            </div>
          ) : (
            <div>
              <label
                htmlFor="user-pin"
                className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
              >
                PIN Login Awal Wali 6 Angka (Opsional)
              </label>
              <input
                id="user-pin"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={pin}
                onChange={(e) =>
                  setPin(e.target.value.replace(/\D/g, '').slice(0, 6))
                }
                placeholder="Contoh: 123456 (kosongkan jika via Google)"
                className="luxury-input px-3.5 py-2 text-sm font-bold tracking-[0.22em] tabular-nums"
              />
              <p className="mt-1 text-[11px] text-[#5A5C52] dark:text-[#C9C2B0]">
                Akun Wali Santri tidak memakai password—hanya Google dan PIN 6 angka. Jika dikosongkan, wali akan membuat PIN sendiri saat pertama masuk dengan Google.
              </p>
            </div>
          )}

          {role === 'wali_santri' && (
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#C6A66B] mb-2">
                Tautkan ke Santri (Opsional)
              </p>
              <SantriClassSelector
                idPrefix="user"
                santriList={santriList}
                value={santriId}
                onChange={setSantriId}
                layout="stack"
                optionalEmptyLabel="-- Belum ditautkan --"
                inputClassName="luxury-input px-3.5 py-2 text-sm"
                kelasLabel="1. Pilih Kelas Santri (Opsional)"
                santriLabel="2. Pilih Santri"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-[#E5DCCB] pt-4 dark:border-[#C6A66B]/20">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="luxury-btn-outline rounded-xl px-3.5 py-2 text-xs font-semibold"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="luxury-btn-emerald rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Akun'}
            </button>
          </div>
        </form>
      </ModalDrawer>
    </div>
  );
}
