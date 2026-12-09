import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  KeyRound,
  Phone,
  Search,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import { DataPagination } from '../../components/ui/DataPagination';
import { EmptyState } from '../../components/ui/EmptyState';
import { TableRowsSkeleton } from '../../components/ui/LoadingSkeleton';
import { ModalDrawer } from '../../components/ui/ModalDrawer';
import { SantriClassSelector } from '../../components/ui/SantriClassSelector';
import { useToast } from '../../components/ui/ToastProvider';
import { useSipondokData } from '../../context/SipondokDataContext';
import { supabase } from '../../lib/supabase';
import { supabaseServerApi } from '../../services/supabaseApi';
import type {
  AuthUser,
  SantriRow,
  WaliLinkRequest,
} from '../../types/sipondok';
import {
  extractSortedKelasOptions,
  formatTanggalIndonesia,
  isValidSixDigitPin,
  isValidWhatsAppContact,
} from '../../utils/sipondokLogic';

const PAGE_SIZE = 6;

export function WaliListPage() {
  const { listUsers, listSantri, createUser, openSantriDetail } =
    useSipondokData();
  const { showToast } = useToast();

  const [waliUsers, setWaliUsers] = useState<
    Array<AuthUser & { created_at: string }>
  >([]);
  const [santriList, setSantriList] = useState<SantriRow[]>([]);
  const [linkRequests, setLinkRequests] = useState<WaliLinkRequest[]>([]);
  const [requestFilter, setRequestFilter] = useState<'menunggu' | 'semua'>(
    'menunggu'
  );
  const [decisionNotes, setDecisionNotes] = useState<Record<number, string>>({});
  const [processingReqId, setProcessingReqId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [query, setQuery] = useState('');
  const [kelasFilter, setKelasFilter] = useState('');
  const [linkFilter, setLinkFilter] = useState<'semua' | 'terhubung' | 'belum'>(
    'semua'
  );
  const [page, setPage] = useState(1);

  // Modal buat akun wali
  const [modalOpen, setModalOpen] = useState(false);
  const [namaLengkap, setNamaLengkap] = useState('');
  const [username, setUsername] = useState('');
  const [noWa, setNoWa] = useState('');
  const [pin, setPin] = useState('');
  const [santriId, setSantriId] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [resettingPinId, setResettingPinId] = useState<string | null>(null);

  async function loadAll() {
    setLoading(true);
    setLoadError('');
    try {
      const sessionToken = supabase
        ? (await supabase.auth.getSession()).data.session?.access_token
        : undefined;

      let waliReqErr = '';
      const [users, santri, reqRes] = await Promise.all([
        listUsers(),
        listSantri('', ''),
        sessionToken
          ? supabaseServerApi
              .getAdminWaliRequests(sessionToken)
              .catch((e) => {
                waliReqErr =
                  e instanceof Error
                    ? e.message
                    : 'Gagal memuat daftar pengajuan wali santri.';
                return { requests: [] as WaliLinkRequest[] };
              })
          : Promise.resolve({ requests: [] as WaliLinkRequest[] }),
      ]);
      setWaliUsers(users.filter((u) => u.role === 'wali_santri'));
      setSantriList(santri);
      setLinkRequests(reqRes.requests);
      if (waliReqErr) {
        setLoadError(waliReqErr);
      }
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

  async function handleDecideRequest(
    reqItem: WaliLinkRequest,
    decision: 'disetujui' | 'ditolak'
  ) {
    if (!supabase) return;
    setProcessingReqId(reqItem.id);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error('Sesi Admin tidak valid. Silakan login ulang.');
      }

      const note = decisionNotes[reqItem.id]?.trim();
      await supabaseServerApi.decideWaliRequest(
        session.access_token,
        reqItem.id,
        {
          decision,
          catatan_admin: note || undefined,
        }
      );

      showToast({
        variant: decision === 'disetujui' ? 'success' : 'info',
        title:
          decision === 'disetujui'
            ? 'Penautan Wali Disetujui'
            : 'Penautan Wali Ditolak',
        message:
          decision === 'disetujui'
            ? `Akun ${reqItem.wali?.nama_lengkap ?? 'Wali'} kini terhubung ke santri ${reqItem.santri?.nama_santri ?? reqItem.nomor_induk_input}.`
            : `Permintaan untuk NIS ${reqItem.nomor_induk_input} ditandai ditolak.`,
      });
      await loadAll();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal Memproses Pengajuan',
        message:
          err instanceof Error
            ? err.message
            : 'Terjadi kesalahan saat memproses pengajuan wali.',
      });
    } finally {
      setProcessingReqId(null);
    }
  }

  async function handleResetWaliPin(targetWali: AuthUser & { created_at: string }) {
    if (!supabase) return;
    setResettingPinId(targetWali.id);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error('Sesi Admin tidak valid. Silakan login ulang.');
      }

      const res = await supabaseServerApi.adminResetWaliPin(
        session.access_token,
        targetWali.id
      );
      showToast({
        variant: 'success',
        title: 'PIN Wali Direset',
        message:
          res.message ||
          `PIN akun ${targetWali.nama_lengkap} direset. Wali wajib membuat PIN baru saat login berikutnya.`,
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

  const kelasOptions = extractSortedKelasOptions(santriList);
  const normalizedKelasFilter = kelasFilter.trim().toLowerCase();

  const filtered = waliUsers.filter((w) => {
    const linked = santriList.filter((s) => s.wali_user_id === w.id);
    const term = query.trim().toLowerCase();
    const matchKelas =
      !normalizedKelasFilter ||
      linked.some(
        (s) => String(s.kelas ?? '').trim().toLowerCase() === normalizedKelasFilter
      );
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
    return matchKelas && matchQuery && matchFilter;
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
    if (!namaLengkap.trim() || !username.trim()) {
      setFormError('Nama lengkap dan username wajib diisi.');
      return;
    }
    const cleanPin = pin.replace(/\D/g, '').slice(0, 6);
    if (cleanPin.length > 0 && !isValidSixDigitPin(cleanPin)) {
      setFormError(
        'PIN awal harus tepat 6 digit angka (atau kosongkan agar Wali membuat PIN sendiri saat pertama login Google).'
      );
      return;
    }

    setSaving(true);
    try {
      const created = await createUser({
        nama_lengkap: namaLengkap.trim(),
        username: username.trim(),
        no_wa: noWa.trim() || undefined,
        pin: cleanPin || undefined,
        role: 'wali_santri',
        santri_id: santriId ? Number(santriId) : undefined,
      });
      setNamaLengkap('');
      setUsername('');
      setNoWa('');
      setPin('');
      setSantriId('');
      setModalOpen(false);
      showToast({
        variant: 'success',
        title: 'Akun Wali Santri Dibuat',
        message: `Akun @${created.username} siap digunakan dengan PIN 6 angka / Google.`,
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

  const pendingCount = linkRequests.filter(
    (r) => r.status === 'menunggu'
  ).length;
  const visibleRequests =
    requestFilter === 'menunggu'
      ? linkRequests.filter((r) => r.status === 'menunggu')
      : linkRequests;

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

      {/* Antrean Persetujuan Permintaan Hubungan Wali - Santri */}
      <section className="luxury-card min-w-0 overflow-hidden rounded-2xl">
        <div className="flex flex-col gap-3 border-b border-[#E5DCCB] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6 dark:border-[#C6A66B]/20">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#C6A66B]/45 bg-[#123D32] text-[#C6A66B]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-[#123D32] dark:text-[#FFFDF8]">
                  Permintaan Penautan Akun Wali Santri
                </h2>
                {pendingCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-[#C6A66B]/55 bg-[#C6A66B]/18 px-2 py-0.5 text-[11px] font-bold text-[#8C6D32] dark:text-[#C6A66B]">
                    <Clock className="h-3 w-3" />
                    <span className="tabular-nums">
                      {pendingCount} Menunggu Persetujuan
                    </span>
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                Wali yang mendaftar mandiri tanpa kode verifikasi pondok akan
                muncul di sini untuk ditinjau sebelum memperoleh akses data santri.
              </p>
            </div>
          </div>

          <div className="inline-flex rounded-xl border border-[#E5DCCB] bg-[#F2ECE0] p-1 self-start sm:self-auto dark:border-[#C6A66B]/20 dark:bg-[#0B261F]">
            <button
              type="button"
              onClick={() => setRequestFilter('menunggu')}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                requestFilter === 'menunggu'
                  ? 'bg-[#123D32] text-[#FFFDF8] shadow-xs dark:bg-[#194B3C] dark:text-[#C6A66B]'
                  : 'text-[#5A5C52] hover:text-[#123D32] dark:text-[#C9C2B0] dark:hover:text-[#FFFDF8]'
              }`}
            >
              Menunggu ({pendingCount})
            </button>
            <button
              type="button"
              onClick={() => setRequestFilter('semua')}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                requestFilter === 'semua'
                  ? 'bg-[#123D32] text-[#FFFDF8] shadow-xs dark:bg-[#194B3C] dark:text-[#C6A66B]'
                  : 'text-[#5A5C52] hover:text-[#123D32] dark:text-[#C9C2B0] dark:hover:text-[#FFFDF8]'
              }`}
            >
              Semua ({linkRequests.length})
            </button>
          </div>
        </div>

        <div className="divide-y divide-[#E5DCCB]/70 dark:divide-[#C6A66B]/15">
          {visibleRequests.length === 0 ? (
            <div className="px-5 py-8 text-center text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
              {requestFilter === 'menunggu'
                ? 'Tidak ada permintaan penautan wali-santri yang sedang menunggu persetujuan.'
                : 'Belum ada riwayat pengajuan penautan wali-santri.'}
            </div>
          ) : (
            visibleRequests.map((reqItem) => {
              const isPending = reqItem.status === 'menunggu';
              const isBusy = processingReqId === reqItem.id;
              return (
                <div
                  key={reqItem.id}
                  className="flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="min-w-0 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[#252822] dark:text-[#FFFDF8]">
                        {reqItem.wali?.nama_lengkap ?? 'Akun Wali'}
                      </span>
                      <span className="text-[#5A5C52] dark:text-[#C9C2B0]">
                        @{reqItem.wali?.username ?? '-'}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold ${
                          reqItem.status === 'disetujui'
                            ? 'border border-[#194B3C]/25 bg-[#194B3C]/10 text-[#123D32] dark:border-[#C6A66B]/30 dark:bg-[#194B3C]/50 dark:text-[#C6A66B]'
                            : reqItem.status === 'ditolak'
                              ? 'border border-[#762F3B]/35 bg-[#762F3B]/10 text-[#762F3B] dark:bg-[#762F3B]/25 dark:text-[#E89AA6]'
                              : 'border border-[#C6A66B]/50 bg-[#C6A66B]/18 text-[#8C6D32] dark:text-[#C6A66B]'
                        }`}
                      >
                        {reqItem.status === 'disetujui' ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : reqItem.status === 'ditolak' ? (
                          <XCircle className="h-3 w-3" />
                        ) : (
                          <Clock className="h-3 w-3" />
                        )}
                        <span className="capitalize">{reqItem.status}</span>
                      </span>
                    </div>

                    <p className="text-[#5A5C52] dark:text-[#C9C2B0]">
                      WA:{' '}
                      <span className="tabular-nums font-semibold">
                        {reqItem.wali?.no_wa || '-'}
                      </span>
                      {reqItem.wali?.email ? ` · Email: ${reqItem.wali.email}` : ''}
                    </p>

                    <div className="luxury-surface-soft rounded-xl px-3.5 py-2.5">
                      <p className="font-bold text-[#252822] dark:text-[#FFFDF8]">
                        Target Santri:{' '}
                        <span className="tabular-nums text-[#123D32] dark:text-[#C6A66B]">
                          {reqItem.santri?.nomor_induk ?? reqItem.nomor_induk_input}
                        </span>{' '}
                        — {reqItem.santri?.nama_santri ?? 'Santri'} (
                        {reqItem.santri?.kelas ?? '-'})
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#5A5C52] dark:text-[#C9C2B0]">
                        Wali tercatat di data santri:{' '}
                        <strong>{reqItem.santri?.nama_wali ?? '-'}</strong> (
                        <span className="tabular-nums">
                          {reqItem.santri?.no_wa_wali ?? '-'}
                        </span>
                        ) · Diajukan{' '}
                        {formatTanggalIndonesia(reqItem.created_at.slice(0, 10))}
                      </p>
                      {reqItem.catatan_wali && (
                        <p className="mt-1 text-[11px] italic text-[#252822] dark:text-[#E5DCCB]">
                          Catatan wali: &ldquo;{reqItem.catatan_wali}&rdquo;
                        </p>
                      )}
                      {!isPending && reqItem.catatan_admin && (
                        <p className="mt-1 text-[11px] text-[#5A5C52] dark:text-[#C9C2B0]">
                          Keterangan admin: {reqItem.catatan_admin}
                        </p>
                      )}
                    </div>
                  </div>

                  {isPending && (
                    <div className="flex flex-col gap-2 lg:w-80 shrink-0">
                      <input
                        type="text"
                        value={decisionNotes[reqItem.id] ?? ''}
                        onChange={(e) =>
                          setDecisionNotes((prev) => ({
                            ...prev,
                            [reqItem.id]: e.target.value,
                          }))
                        }
                        placeholder="Catatan keputusan (opsional)"
                        className="luxury-input px-3.5 py-2 text-xs"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleDecideRequest(reqItem, 'disetujui')
                          }
                          className="luxury-btn-emerald inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>
                            {isBusy ? 'Memproses...' : 'Setujui & Tautkan'}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleDecideRequest(reqItem, 'ditolak')
                          }
                          className="luxury-btn-burgundy inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold disabled:opacity-50"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Tolak</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>

      <section className="luxury-card min-w-0 overflow-hidden rounded-2xl">
        <div className="border-b border-[#E5DCCB] p-4 sm:p-6 space-y-4 dark:border-[#C6A66B]/20">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#C6A66B]">
                Akun Orang Tua / Wali
              </p>
              <h2 className="mt-0.5 text-base font-bold text-[#123D32] dark:text-[#FFFDF8]">
                Direktori Akun Wali Santri
              </h2>
              <p className="mt-0.5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                Kelola akun portal wali santri, validitas nomor WhatsApp, dan tautan ke data putra mereka.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="luxury-btn-emerald inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold whitespace-nowrap shrink-0"
            >
              <UserPlus className="h-3.5 w-3.5 shrink-0" />
              <span>Tambah Akun Wali</span>
            </button>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
            <select
              aria-label="Filter kelas santri wali"
              value={kelasFilter}
              onChange={(e) => {
                setKelasFilter(e.target.value);
                setPage(1);
              }}
              className="luxury-input w-full sm:w-44 px-3.5 py-2.5 text-xs font-semibold"
            >
              <option value="">Semua Kelas Anak</option>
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
                placeholder={
                  kelasFilter
                    ? `Cari wali / santri di ${kelasFilter}...`
                    : 'Cari nama wali, @username, nomor WA, atau nama santri...'
                }
                className="luxury-input py-2.5 pl-9 pr-4 text-sm"
              />
            </div>

            <div className="flex flex-wrap sm:inline-flex items-center gap-1 rounded-xl border border-[#E5DCCB] bg-[#F2ECE0] p-1 w-full sm:w-auto dark:border-[#C6A66B]/20 dark:bg-[#0B261F]">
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
                  className={`flex-1 sm:flex-initial rounded-lg px-3 py-1.5 text-center text-xs font-bold transition-colors ${
                    linkFilter === item.id
                      ? 'bg-[#123D32] text-[#FFFDF8] shadow-xs dark:bg-[#194B3C] dark:text-[#C6A66B]'
                      : 'text-[#5A5C52] hover:text-[#123D32] dark:text-[#C9C2B0] dark:hover:text-[#FFFDF8]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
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
                      <p className="text-sm font-bold text-[#252822] dark:text-[#FFFDF8]">
                        {w.nama_lengkap}
                      </p>
                      <p className="text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                        @{w.username}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 text-xs font-bold ${
                        validWa
                          ? 'text-[#123D32] dark:text-[#C6A66B]'
                          : 'text-[#762F3B] dark:text-[#E89AA6]'
                      }`}
                    >
                      {validWa ? 'WA aktif' : 'Perlu cek WA'}
                    </span>
                  </div>

                  <p className="inline-flex items-center gap-1.5 text-xs text-[#252822] tabular-nums dark:text-[#E5DCCB]">
                    <Phone className="h-3.5 w-3.5 text-[#C6A66B] shrink-0" />
                    <span>{w.no_wa || '-'}</span>
                  </p>

                  <div>
                    {linked.length === 0 ? (
                      <span className="text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                        Belum terhubung ke data santri
                      </span>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {linked.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => openSantriDetail(s.id)}
                            className="inline-flex max-w-full items-center gap-1.5 rounded-xl border border-[#C6A66B]/45 bg-[#F2ECE0] px-2.5 py-1.5 text-xs font-bold text-[#123D32] hover:border-[#C6A66B] transition-colors dark:bg-[#0B261F] dark:text-[#C6A66B]"
                          >
                            <Users className="h-3 w-3 shrink-0" />
                            <span className="truncate">{s.nama_santri}</span>
                            <span className="text-[11px] opacity-80 tabular-nums shrink-0">
                              ({s.nomor_induk})
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="pt-1">
                    <button
                      type="button"
                      disabled={resettingPinId === w.id}
                      onClick={() => void handleResetWaliPin(w)}
                      className="luxury-btn-outline inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-bold disabled:opacity-50"
                    >
                      <KeyRound className="h-3.5 w-3.5 text-[#C6A66B]" />
                      <span>
                        {resettingPinId === w.id
                          ? 'Mereset PIN...'
                          : 'Reset PIN Wali'}
                      </span>
                    </button>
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
                <th className="px-5 py-3.5">Wali Santri</th>
                <th className="px-4 py-3.5">Kontak WhatsApp</th>
                <th className="px-5 py-3.5">Santri Terhubung</th>
                <th className="px-4 py-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5DCCB]/70 dark:divide-[#C6A66B]/15">
              {loading ? (
                <TableRowsSkeleton rows={4} columns={4} />
              ) : paginated.length === 0 ? (
                <tr>
                  <td colSpan={4}>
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
                  const validWa = w.no_wa
                    ? isValidWhatsAppContact(w.no_wa)
                    : false;
                  return (
                    <tr
                      key={w.id}
                      className="hover:bg-[#F2ECE0]/45 transition-colors dark:hover:bg-[#16473A]/35"
                    >
                      <td className="px-5 py-3.5">
                        <p className="font-bold text-[#252822] dark:text-[#FFFDF8]">
                          {w.nama_lengkap}
                        </p>
                        <p className="text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                          @{w.username}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#252822] tabular-nums dark:text-[#E5DCCB]">
                          <Phone className="h-3.5 w-3.5 text-[#C6A66B]" />
                          {w.no_wa || '-'}
                        </p>
                        <p
                          className={`mt-0.5 text-xs ${
                            validWa
                              ? 'text-[#123D32] font-semibold dark:text-[#C6A66B]'
                              : 'text-[#762F3B] font-bold dark:text-[#E89AA6]'
                          }`}
                        >
                          {validWa ? 'Kontak WA aktif' : 'Nomor perlu dicek'}
                        </p>
                      </td>
                      <td className="px-5 py-3.5">
                        {linked.length === 0 ? (
                          <span className="text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                            Belum terhubung ke data santri
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            {linked.map((s) => (
                              <button
                                key={s.id}
                                type="button"
                                onClick={() => openSantriDetail(s.id)}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-[#C6A66B]/45 bg-[#F2ECE0] px-2.5 py-1 text-xs font-bold text-[#123D32] hover:border-[#C6A66B] transition-colors dark:bg-[#0B261F] dark:text-[#C6A66B]"
                              >
                                <Users className="h-3 w-3 shrink-0" />
                                <span>{s.nama_santri}</span>
                                <span className="text-[11px] opacity-80 tabular-nums">
                                  ({s.nomor_induk})
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={resettingPinId === w.id}
                          onClick={() => void handleResetWaliPin(w)}
                          className="luxury-btn-outline inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold disabled:opacity-50"
                        >
                          <KeyRound className="h-3 w-3 text-[#C6A66B]" />
                          <span>
                            {resettingPinId === w.id ? 'Mereset...' : 'Reset PIN'}
                          </span>
                        </button>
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
              className="rounded-xl border border-[#762F3B]/45 bg-[#FFFDF8] px-3.5 py-2 text-xs text-[#762F3B] dark:bg-[#2A1418] dark:text-[#E89AA6]"
            >
              {formError}
            </div>
          )}

          <div>
            <label
              htmlFor="wl-nama"
              className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
            >
              Nama Lengkap Wali
            </label>
            <input
              id="wl-nama"
              type="text"
              value={namaLengkap}
              onChange={(e) => setNamaLengkap(e.target.value)}
              placeholder="Contoh: Bpk. Hendra Kusuma"
              className="luxury-input px-3.5 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="wl-user"
                className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
              >
                Username
              </label>
              <input
                id="wl-user"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="wali.hendra"
                className="luxury-input px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="wl-wa"
                className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
              >
                Nomor WhatsApp
              </label>
              <input
                id="wl-wa"
                type="text"
                value={noWa}
                onChange={(e) => setNoWa(e.target.value)}
                placeholder="081234567890"
                className="luxury-input px-3.5 py-2 text-sm tabular-nums"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="wl-pin"
              className="block text-xs font-semibold text-[#123D32] mb-1.5 dark:text-[#E5DCCB]"
            >
              PIN Login Awal 6 Angka (Opsional)
            </label>
            <input
              id="wl-pin"
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={pin}
              onChange={(e) =>
                setPin(e.target.value.replace(/\D/g, '').slice(0, 6))
              }
              placeholder="Contoh: 123456 (kosongkan jika buat sendiri)"
              className="luxury-input px-3.5 py-2 text-sm font-bold tracking-[0.22em] tabular-nums"
            />
            <p className="mt-1 text-[11px] text-[#5A5C52] dark:text-[#C9C2B0]">
              Wali santri masuk menggunakan Google atau PIN 6 angka tanpa password.
            </p>
          </div>

          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#C6A66B] mb-2">
              Tautkan Langsung ke Santri (Opsional)
            </p>
            <SantriClassSelector
              idPrefix="wl"
              santriList={santriList}
              value={santriId}
              onChange={setSantriId}
              layout="stack"
              optionalEmptyLabel="— Belum ditautkan —"
              inputClassName="luxury-input px-3 py-2 text-xs font-medium"
              kelasLabel="1. Pilih Kelas Santri (Opsional)"
              santriLabel="2. Pilih Santri"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-[#E5DCCB] pt-3 dark:border-[#C6A66B]/20">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="luxury-btn-outline rounded-xl px-4 py-2 text-xs font-semibold"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="luxury-btn-emerald rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
            >
              {saving ? 'Menyimpan...' : 'Simpan Akun Wali'}
            </button>
          </div>
        </form>
      </ModalDrawer>
    </div>
  );
}
