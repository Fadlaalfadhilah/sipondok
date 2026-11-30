import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Phone,
  Search,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { DataPagination } from '../../components/ui/DataPagination';
import { EmptyState } from '../../components/ui/EmptyState';
import { TableRowsSkeleton } from '../../components/ui/LoadingSkeleton';
import { ModalDrawer } from '../../components/ui/ModalDrawer';
import { useToast } from '../../components/ui/ToastProvider';
import { useSipondokData } from '../../context/SipondokDataContext';
import type { AuthUser, SantriRow } from '../../types/sipondok';
import { isValidWhatsAppContact } from '../../utils/sipondokLogic';

const PAGE_SIZE = 6;

export function WaliListPage() {
  const { listUsers, listSantri, createUser, openSantriDetail } =
    useSipondokData();
  const { showToast } = useToast();

  const [waliUsers, setWaliUsers] = useState<
    Array<AuthUser & { created_at: string }>
  >([]);
  const [santriList, setSantriList] = useState<SantriRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [query, setQuery] = useState('');
  const [linkFilter, setLinkFilter] = useState<'semua' | 'terhubung' | 'belum'>(
    'semua'
  );
  const [page, setPage] = useState(1);

  // Modal buat akun wali
  const [modalOpen, setModalOpen] = useState(false);
  const [namaLengkap, setNamaLengkap] = useState('');
  const [username, setUsername] = useState('');
  const [noWa, setNoWa] = useState('');
  const [password, setPassword] = useState('');
  const [santriId, setSantriId] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  async function loadAll() {
    setLoading(true);
    setLoadError('');
    try {
      const [users, santri] = await Promise.all([
        listUsers(),
        listSantri('', ''),
      ]);
      setWaliUsers(users.filter((u) => u.role === 'wali_santri'));
      setSantriList(santri);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Gagal memuat daftar wali santri.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  const filtered = waliUsers.filter((w) => {
    const linked = santriList.filter((s) => s.wali_user_id === w.id);
    const term = query.trim().toLowerCase();
    const matchQuery =
      !term ||
      w.nama_lengkap.toLowerCase().includes(term) ||
      w.username.toLowerCase().includes(term) ||
      (w.no_wa ?? '').toLowerCase().includes(term) ||
      linked.some(
        (s) =>
          s.nama_santri.toLowerCase().includes(term) ||
          s.nomor_induk.toLowerCase().includes(term)
      );
    const matchFilter =
      linkFilter === 'semua'
        ? true
        : linkFilter === 'terhubung'
          ? linked.length > 0
          : linked.length === 0;
    return matchQuery && matchFilter;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setFormError('');
    if (!namaLengkap.trim() || !username.trim() || password.length < 6) {
      setFormError(
        'Nama lengkap, username, dan password minimal 6 karakter wajib diisi.'
      );
      return;
    }

    setSaving(true);
    try {
      const created = await createUser({
        nama_lengkap: namaLengkap.trim(),
        username: username.trim(),
        no_wa: noWa.trim() || undefined,
        password,
        role: 'wali_santri',
        santri_id: santriId ? Number(santriId) : undefined,
      });
      setNamaLengkap('');
      setUsername('');
      setNoWa('');
      setPassword('');
      setSantriId('');
      setModalOpen(false);
      showToast({
        variant: 'success',
        title: 'Akun Wali Santri Dibuat',
        message: `Akun @${created.username} siap digunakan.`,
      });
      await loadAll();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal membuat akun wali santri.'
      );
    } finally {
      setSaving(false);
    }
  }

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

      <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 p-4 sm:p-5 space-y-4 dark:border-slate-800">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Direktori Akun Wali Santri
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Kelola akun portal wali santri, validitas nomor WhatsApp, dan tautan ke data putra mereka.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0"
            >
              <UserPlus className="h-3.5 w-3.5 shrink-0" />
              <span>Tambah Akun Wali</span>
            </button>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative flex-1 min-w-0">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <label htmlFor="cari-wali" className="sr-only">
                Cari nama wali, username, nomor WA, atau nama santri
              </label>
              <input
                id="cari-wali"
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari nama wali, @username, nomor WA, atau nama santri..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-2.5 pl-9 pr-4 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div className="flex flex-wrap sm:inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 w-full sm:w-auto dark:bg-slate-800">
              {(
                [
                  { id: 'semua', label: 'Semua' },
                  { id: 'terhubung', label: 'Terhubung' },
                  { id: 'belum', label: 'Belum Ditautkan' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setLinkFilter(item.id);
                    setPage(1);
                  }}
                  className={`flex-1 sm:flex-initial rounded-md px-3 py-1.5 text-center text-xs font-medium transition-colors ${
                    linkFilter === item.id
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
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
          ) : paginated.length === 0 ? (
            <EmptyState
              icon={UserCheck}
              title="Belum ada akun wali yang sesuai"
              description="Tambahkan akun login baru untuk wali santri atau ubah kata kunci pencarian Anda."
              actionLabel="Tambah Akun Wali"
              onAction={() => setModalOpen(true)}
            />
          ) : (
            paginated.map((w) => {
              const linked = santriList.filter((s) => s.wali_user_id === w.id);
              const validWa = w.no_wa ? isValidWhatsAppContact(w.no_wa) : false;
              return (
                <div key={w.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {w.nama_lengkap}
                      </p>
                      <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        @{w.username}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 text-xs font-medium ${
                        validWa
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {validWa ? 'WA aktif' : 'Perlu cek WA'}
                    </span>
                  </div>

                  <p className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-700 tabular-nums dark:text-slate-300">
                    <Phone className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span>{w.no_wa || '-'}</span>
                  </p>

                  <div>
                    {linked.length === 0 ? (
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        Belum terhubung ke data santri
                      </span>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {linked.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => openSantriDetail(s.id)}
                            className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5 text-xs font-medium text-emerald-900 hover:bg-emerald-100 transition-colors dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-900/60"
                          >
                            <Users className="h-3 w-3 shrink-0" />
                            <span className="truncate">{s.nama_santri}</span>
                            <span className="font-mono text-[11px] opacity-80 shrink-0">
                              ({s.nomor_induk})
                            </span>
                          </button>
                        ))}
                      </div>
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
                <th className="px-5 py-3">Wali Santri</th>
                <th className="px-4 py-3">Kontak WhatsApp</th>
                <th className="px-5 py-3">Santri Terhubung</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <TableRowsSkeleton rows={4} columns={3} />
              ) : paginated.length === 0 ? (
                <tr>
                  <td colSpan={3}>
                    <EmptyState
                      icon={UserCheck}
                      title="Belum ada akun wali yang sesuai"
                      description="Tambahkan akun login baru untuk wali santri atau ubah kata kunci pencarian Anda."
                      actionLabel="Tambah Akun Wali"
                      onAction={() => setModalOpen(true)}
                    />
                  </td>
                </tr>
              ) : (
                paginated.map((w) => {
                  const linked = santriList.filter((s) => s.wali_user_id === w.id);
                  const validWa = w.no_wa ? isValidWhatsAppContact(w.no_wa) : false;
                  return (
                    <tr
                      key={w.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {w.nama_lengkap}
                        </p>
                        <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                          @{w.username}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-800 tabular-nums dark:text-slate-200">
                          <Phone className="h-3.5 w-3.5 text-slate-400" />
                          {w.no_wa || '-'}
                        </p>
                        <p
                          className={`mt-0.5 text-xs ${
                            validWa
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400 font-medium'
                          }`}
                        >
                          {validWa ? 'Kontak WA aktif' : 'Nomor perlu dicek'}
                        </p>
                      </td>
                      <td className="px-5 py-3.5">
                        {linked.length === 0 ? (
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            Belum terhubung ke data santri
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            {linked.map((s) => (
                              <button
                                key={s.id}
                                type="button"
                                onClick={() => openSantriDetail(s.id)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1 text-xs font-medium text-emerald-900 hover:bg-emerald-100 transition-colors dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-900/60"
                              >
                                <Users className="h-3 w-3 shrink-0" />
                                <span>{s.nama_santri}</span>
                                <span className="font-mono text-[11px] opacity-80">
                                  ({s.nomor_induk})
                                </span>
                              </button>
                            ))}
                          </div>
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
          totalItems={filtered.length}
          onPageChange={setPage}
        />
      </section>

      <ModalDrawer
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Buat Akun Login Wali Santri"
        subtitle="Wali santri hanya dapat melihat tagihan & tabungan putra yang ditautkan."
        variant="modal"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {formError && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
            >
              {formError}
            </div>
          )}

          <div>
            <label
              htmlFor="wl-nama"
              className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
            >
              Nama Lengkap Wali
            </label>
            <input
              id="wl-nama"
              type="text"
              value={namaLengkap}
              onChange={(e) => setNamaLengkap(e.target.value)}
              placeholder="Contoh: Bpk. Hendra Kusuma"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="wl-user"
                className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
              >
                Username
              </label>
              <input
                id="wl-user"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="wali.hendra"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="wl-wa"
                className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
              >
                Nomor WhatsApp
              </label>
              <input
                id="wl-wa"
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
              htmlFor="wl-pass"
              className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
            >
              Password (min. 6 karakter)
            </label>
            <input
              id="wl-pass"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="wl-santri"
              className="block text-xs font-medium text-slate-700 mb-1 dark:text-slate-300"
            >
              Tautkan Langsung ke Santri (Opsional)
            </label>
            <select
              id="wl-santri"
              value={santriId}
              onChange={(e) => setSantriId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="">— Pilih santri —</option>
              {santriList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nomor_induk} — {s.nama_santri} ({s.kelas})
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {saving ? 'Menyimpan...' : 'Simpan Akun Wali'}
            </button>
          </div>
        </form>
      </ModalDrawer>
    </div>
  );
}
