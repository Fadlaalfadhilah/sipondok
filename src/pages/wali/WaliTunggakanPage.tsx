import { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Eye,
  Search,
} from 'lucide-react';
import { DataPagination } from '../../components/ui/DataPagination';
import { EmptyState } from '../../components/ui/EmptyState';
import { ModalDrawer } from '../../components/ui/ModalDrawer';
import { useSipondokData } from '../../context/SipondokDataContext';
import type {
  TunggakanRow,
  WaliAnakSummary,
  WaliRoute,
} from '../../types/sipondok';
import {
  formatRupiah,
  formatTanggalIndonesia,
  isPastDueDate,
} from '../../utils/sipondokLogic';

interface WaliTunggakanPageProps {
  onBack: (route: WaliRoute) => void;
}

const PAGE_SIZE = 5;

export function WaliTunggakanPage({ onBack }: WaliTunggakanPageProps) {
  const {
    getWaliAnak,
    getWaliTunggakan,
    selectedWaliSantriId,
    setSelectedWaliSantriId,
  } = useSipondokData();
  const [anakList, setAnakList] = useState<WaliAnakSummary[]>([]);
  const [tunggakanAnak, setTunggakanAnak] = useState<TunggakanRow[]>([]);
  const [childFilterId, setChildFilterId] = useState<number | 'semua'>(
    selectedWaliSantriId ?? 'semua'
  );
  const [selectedTunggakan, setSelectedTunggakan] =
    useState<TunggakanRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'semua' | 'belum-lunas' | 'lunas'
  >('semua');
  const [page, setPage] = useState(1);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setErrorMsg('');
      try {
        const [anakRows, rows] = await Promise.all([
          getWaliAnak(),
          getWaliTunggakan(),
        ]);
        if (!active) return;
        setAnakList(anakRows);
        setTunggakanAnak(rows);
        if (
          selectedWaliSantriId &&
          anakRows.some((a) => a.id === selectedWaliSantriId)
        ) {
          setChildFilterId(selectedWaliSantriId);
        } else {
          setChildFilterId('semua');
        }
      } catch (err) {
        if (active) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Gagal memuat rincian tunggakan anak.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [getWaliAnak, getWaliTunggakan, selectedWaliSantriId]);

  const term = query.trim().toLowerCase();
  const filtered = tunggakanAnak.filter((t) => {
    const matchChild =
      childFilterId === 'semua' || t.santri_id === childFilterId;
    const matchQ =
      !term ||
      t.nama_santri.toLowerCase().includes(term) ||
      t.jenis_tagihan.toLowerCase().includes(term) ||
      t.keterangan.toLowerCase().includes(term);
    const isPaid = t.status_lunas === 'lunas' || Number(t.sisa_nominal) <= 0;
    const matchF =
      statusFilter === 'semua'
        ? true
        : statusFilter === 'lunas'
          ? isPaid
          : !isPaid;
    return matchChild && matchQ && matchF;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onBack('wali-dashboard')}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Kembali ke Beranda Wali</span>
        </button>

        {anakList.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setChildFilterId('semua');
                setPage(1);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                childFilterId === 'semua'
                  ? 'bg-emerald-700 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              Semua Putra
            </button>
            {anakList.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => {
                  setChildFilterId(a.id);
                  setSelectedWaliSantriId(a.id);
                  setPage(1);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                  childFilterId === a.id
                    ? 'bg-emerald-700 text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                }`}
              >
                {a.nama_santri}
              </button>
            ))}
          </div>
        )}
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

      <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 p-4 sm:p-5 space-y-4 dark:border-slate-800">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Rincian Tunggakan &amp; Tagihan Anak
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Menampilkan tagihan resmi santri yang terhubung dengan akun Anda (akses lihat saja).
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 min-w-0 sm:max-w-sm">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <label htmlFor="cari-wali-tunggakan" className="sr-only">
                Cari tagihan
              </label>
              <input
                id="cari-wali-tunggakan"
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari jenis tagihan atau nama putra..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div className="flex flex-wrap sm:inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 w-full sm:w-auto dark:bg-slate-800">
              {(
                [
                  { id: 'semua', label: 'Semua' },
                  { id: 'belum-lunas', label: 'Belum Lunas' },
                  { id: 'lunas', label: 'Lunas' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(item.id);
                    setPage(1);
                  }}
                  className={`flex-1 sm:flex-initial whitespace-nowrap rounded-md px-2 sm:px-3 py-1.5 text-center text-xs font-medium transition-colors ${
                    statusFilter === item.id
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

        {loading ? (
          <div className="p-4 sm:p-6 space-y-3 animate-pulse">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-16 rounded-lg bg-slate-100 dark:bg-slate-800"
              />
            ))}
          </div>
        ) : anakList.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
              Akun wali Anda belum terhubung ke data santri di database.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Silakan hubungkan akun menggunakan Nomor Induk Santri dan Kode Verifikasi Pondok dari menu Beranda Wali.
            </p>
            <button
              type="button"
              onClick={() => onBack('wali-dashboard')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 transition-colors"
            >
              <span>Hubungkan Data Santri</span>
            </button>
          </div>
        ) : paginated.length === 0 ? (
          <EmptyState
            icon={CheckCircle2}
            title="Tidak ada tunggakan pada filter ini"
            description="Alhamdulillah, seluruh kewajiban administrasi yang sesuai pencarian sudah terpenuhi."
          />
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {paginated.map((t) => {
              const sisa = Number(t.sisa_nominal);
              const nominalTagihan = Number(t.nominal_tagihan);
              const sudahDibayar = Math.max(0, nominalTagihan - sisa);
              const overdue = isPastDueDate(t);

              return (
                <div
                  key={t.id}
                  className="flex flex-col gap-3 p-4 sm:p-5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                      {t.nama_santri} ·{' '}
                      <span className="font-mono">{t.nomor_induk}</span>
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {t.jenis_tagihan}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {t.keterangan}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                      Total tagihan {formatRupiah(nominalTagihan)} · Sudah dibayar{' '}
                      {formatRupiah(sudahDibayar)} · Batas bayar{' '}
                      {formatTanggalIndonesia(t.batas_pembayaran)}
                    </p>
                  </div>

                  <div className="flex flex-row sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0 pt-1 sm:pt-0">
                    <div className="sm:text-right">
                      <p className="font-mono text-lg font-bold text-slate-900 tabular-nums dark:text-white">
                        {t.status_lunas === 'lunas' || sisa === 0
                          ? 'Rp0'
                          : formatRupiah(sisa)}
                      </p>
                      {t.status_lunas === 'lunas' || sisa === 0 ? (
                        <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Lunas</span>
                        </p>
                      ) : overdue ? (
                        <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-rose-700 dark:text-rose-400">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span>Lewat batas pembayaran</span>
                        </p>
                      ) : (
                        <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400">
                          <Clock className="h-3.5 w-3.5" />
                          <span>
                            {t.status_lunas === 'sebagian'
                              ? 'Terbayar sebagian'
                              : 'Sisa belum lunas'}
                          </span>
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedTunggakan(t)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Detail</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <DataPagination
          page={currentPage}
          pageSize={PAGE_SIZE}
          totalItems={filtered.length}
          onPageChange={setPage}
        />
      </section>

      <ModalDrawer
        open={selectedTunggakan !== null}
        onClose={() => setSelectedTunggakan(null)}
        title="Detail Tagihan & Panduan Pembayaran"
        subtitle={
          selectedTunggakan
            ? `${selectedTunggakan.nama_santri} (${selectedTunggakan.nomor_induk})`
            : undefined
        }
        variant="modal"
      >
        {selectedTunggakan &&
          (() => {
            const total = Number(selectedTunggakan.nominal_tagihan);
            const sisa = Number(selectedTunggakan.sisa_nominal);
            const dibayar = Math.max(0, total - sisa);
            const persen =
              total > 0 ? Math.min(100, Math.round((dibayar / total) * 100)) : 0;

            return (
              <div className="space-y-4">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/60">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {selectedTunggakan.jenis_tagihan}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                        {selectedTunggakan.keterangan}
                      </p>
                    </div>
                    <span className="font-mono text-base font-bold text-slate-900 tabular-nums dark:text-white">
                      {sisa === 0 ? 'Rp0' : formatRupiah(sisa)}
                    </span>
                  </div>

                  <div className="mt-3">
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span>Progres Pelunasan</span>
                      <span className="font-mono tabular-nums">{persen}%</span>
                    </div>
                    <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                      <div
                        className="h-full bg-emerald-600 transition-all"
                        style={{ width: `${persen}%` }}
                      />
                    </div>
                  </div>
                </div>

                <dl className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
                  <div className="flex justify-between gap-4 py-2.5">
                    <dt className="text-slate-500 dark:text-slate-400">
                      Total Tagihan
                    </dt>
                    <dd className="font-mono font-medium text-slate-900 tabular-nums dark:text-slate-100">
                      {formatRupiah(total)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 py-2.5">
                    <dt className="text-slate-500 dark:text-slate-400">
                      Sudah Dibayar
                    </dt>
                    <dd className="font-mono font-medium text-emerald-700 tabular-nums dark:text-emerald-400">
                      {formatRupiah(dibayar)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 py-2.5">
                    <dt className="text-slate-500 dark:text-slate-400">
                      Sisa Tagihan
                    </dt>
                    <dd className="font-mono font-semibold text-amber-700 tabular-nums dark:text-amber-400">
                      {formatRupiah(sisa)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 py-2.5">
                    <dt className="text-slate-500 dark:text-slate-400">
                      Batas Pembayaran
                    </dt>
                    <dd className="tabular-nums text-slate-900 dark:text-slate-100">
                      {formatTanggalIndonesia(
                        selectedTunggakan.batas_pembayaran
                      )}
                    </dd>
                  </div>
                </dl>

                <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-950 dark:border-emerald-800/60 dark:bg-emerald-950/30 dark:text-emerald-200">
                  <p className="font-semibold">Cara Pembayaran Administrasi</p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-emerald-900/90 dark:text-emerald-200/90">
                    <li>
                      <strong>Virtual Account BSI:</strong> Transfer menggunakan
                      nomor induk santri{' '}
                      <span className="font-mono font-semibold">
                        {selectedTunggakan.nomor_induk}
                      </span>{' '}
                      (tercatat otomatis).
                    </li>
                    <li>
                      <strong>Pembayaran Tunai:</strong> Dapat dilakukan di
                      Kantor Administrasi Pondok pada jam kerja atau kunjungan
                      hari Ahad dengan meminta kuitansi resmi.
                    </li>
                  </ul>
                </div>

                <div className="flex justify-end border-t border-slate-200 pt-4 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setSelectedTunggakan(null)}
                    className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 transition-colors"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            );
          })()}
      </ModalDrawer>
    </div>
  );
}
