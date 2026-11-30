import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Search,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { EmptyState } from '../../components/ui/EmptyState';
import { TableRowsSkeleton } from '../../components/ui/LoadingSkeleton';
import { ModalDrawer } from '../../components/ui/ModalDrawer';
import { useToast } from '../../components/ui/ToastProvider';
import { useSipondokData } from '../../context/SipondokDataContext';
import type { AuthUser, DbUserRole, SantriRow } from '../../types/sipondok';
import { formatTanggalIndonesia } from '../../utils/sipondokLogic';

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
  const [role, setRole] = useState<DbUserRole>('wali_santri');
  const [santriId, setSantriId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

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
    setRole('wali_santri');
    setSantriId('');
    setFormError('');
    setModalOpen(true);
  }

  async function handleCreateUser(e: FormEvent) {
    e.preventDefault();
    setFormError('');
    if (!namaLengkap.trim() || !username.trim() || password.length < 6) {
      setFormError(
        'Nama lengkap, username, dan password (minimal 6 karakter) wajib diisi.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const created = await createUser({
        nama_lengkap: namaLengkap.trim(),
        username: username.trim().toLowerCase(),
        no_wa: noWa.trim() || undefined,
        password,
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

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div className="flex min-w-0 flex-1 flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative w-full sm:flex-1 sm:min-w-[200px] sm:max-w-sm">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama, username, atau no. WA..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 sm:inline-flex dark:bg-slate-800">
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
                className={`flex-1 sm:flex-initial rounded-md px-2.5 py-1.5 sm:py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  roleFilter === opt.id
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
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
          className="inline-flex w-full sm:w-auto items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0"
        >
          <UserPlus className="h-4 w-4" />
          <span>Tambah Pengguna</span>
        </button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Daftar Pengguna */}
      <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-4 py-4 sm:px-5 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Daftar Akun Terdaftar ({filtered.length})
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Hak akses dibedakan antara Staf Administrasi dan Wali Santri.
          </p>
        </div>

        {/* Mobile Card View */}
        <div className="divide-y divide-slate-100 md:hidden dark:divide-slate-800">
          {loading ? (
            <div className="space-y-3 p-4 animate-pulse">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-20 rounded-lg bg-slate-100 dark:bg-slate-800"
                />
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
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {u.nama_lengkap}
                      </p>
                      <p className="font-mono text-emerald-700 dark:text-emerald-400">
                        @{u.username}
                      </p>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 font-medium ${
                        u.role === 'admin'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400'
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
                  <div className="flex flex-wrap items-center justify-between gap-2 text-slate-500 dark:text-slate-400">
                    <span className="font-mono tabular-nums">
                      WA: {u.no_wa || '-'}
                    </span>
                    <span className="tabular-nums">
                      {formatTanggalIndonesia(u.created_at.slice(0, 10))}
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">
                    Santri:{' '}
                    {u.role === 'admin'
                      ? 'Seluruh Santri'
                      : anak.length > 0
                        ? anak.map((a) => a.nama_santri).join(', ')
                        : 'Belum ditautkan'}
                  </p>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table View */}
        <div className="hidden md:block w-full overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                <th className="px-5 py-3">Nama Lengkap</th>
                <th className="px-4 py-3">Username</th>
                <th className="px-4 py-3">Peran</th>
                <th className="px-4 py-3">WhatsApp</th>
                <th className="px-5 py-3">Santri Tertaut</th>
                <th className="px-5 py-3">Terdaftar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <TableRowsSkeleton rows={5} columns={6} />
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6}>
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
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-5 py-3 text-xs font-medium text-slate-900 dark:text-slate-100">
                        {u.nama_lengkap}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-emerald-700 dark:text-emerald-400">
                        @{u.username}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-medium ${
                            u.role === 'admin'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-emerald-700 dark:text-emerald-400'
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
                      <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums dark:text-slate-400">
                        {u.no_wa || '-'}
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-600 dark:text-slate-300">
                        {u.role === 'admin'
                          ? 'Seluruh Santri'
                          : anak.length > 0
                            ? anak.map((a) => a.nama_santri).join(', ')
                            : 'Belum ditautkan'}
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-500 tabular-nums whitespace-nowrap dark:text-slate-400">
                        {formatTanggalIndonesia(u.created_at.slice(0, 10))}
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
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
            >
              {formError}
            </p>
          )}

          <div>
            <label
              htmlFor="user-role"
              className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
            >
              Peran Akun
            </label>
            <select
              id="user-role"
              value={role}
              onChange={(e) => setRole(e.target.value as DbUserRole)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="wali_santri">Wali Santri (Akses Lihat Data Putra)</option>
              <option value="admin">Admin Pondok (Staf Administrasi)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="user-nama"
              className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
            >
              Nama Lengkap
            </label>
            <input
              id="user-nama"
              type="text"
              value={namaLengkap}
              onChange={(e) => setNamaLengkap(e.target.value)}
              placeholder="Contoh: Bpk. Ahmad Dahlan"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="user-username"
                className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
              >
                Username
              </label>
              <input
                id="user-username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="contoh: wali.ahmad"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
            <div>
              <label
                htmlFor="user-wa"
                className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
              >
                No. WhatsApp (Opsional)
              </label>
              <input
                id="user-wa"
                type="text"
                value={noWa}
                onChange={(e) => setNoWa(e.target.value)}
                placeholder="081234567890"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="user-password"
              className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
            >
              Password (minimal 6 karakter)
            </label>
            <input
              id="user-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Masukkan password awal"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          {role === 'wali_santri' && (
            <div>
              <label
                htmlFor="user-santri"
                className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
              >
                Tautkan ke Santri (Opsional)
              </label>
              <select
                id="user-santri"
                value={santriId}
                onChange={(e) => setSantriId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="">-- Belum ditautkan --</option>
                {santriList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nama_santri} ({s.nomor_induk} · {s.kelas})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-50 transition-colors"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Akun'}
            </button>
          </div>
        </form>
      </ModalDrawer>
    </div>
  );
}
