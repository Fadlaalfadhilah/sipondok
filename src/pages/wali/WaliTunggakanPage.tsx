import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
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
  const shouldReduceMotion = useReducedMotion();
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
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onBack('wali-dashboard')}
          className="luxury-btn-outline inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold"
        >
          <ArrowLeft className="h-4 w-4 text-[#C6A66B]" />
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
              className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition-colors ${
                childFilterId === 'semua'
                  ? 'bg-[#123D32] text-[#FFFDF8] border border-[#C6A66B]/50'
                  : 'luxury-btn-outline'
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
                className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  childFilterId === a.id
                    ? 'bg-[#123D32] text-[#FFFDF8] border border-[#C6A66B]/50'
                    : 'luxury-btn-outline'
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
          className="flex items-start gap-2 rounded-xl border border-[#762F3B]/40 bg-[#762F3B]/10 px-4 py-3 text-xs text-[#762F3B] dark:border-[#A14A58]/50 dark:bg-[#762F3B]/25 dark:text-[#F8F5ED]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <section className="luxury-card min-w-0 overflow-hidden rounded-2xl">
        <div className="border-b border-[#E5DCCB] p-5 sm:p-6 space-y-4 dark:border-[#C6A66B]/20">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-[#C6A66B]">
              Administrasi Kewajiban Putra
            </p>
            <h2 className="mt-0.5 text-lg font-bold text-[#123D32] dark:text-[#F8F5ED]">
              Rincian Tunggakan &amp; Tagihan Anak
            </h2>
            <p className="mt-0.5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
              Menampilkan tagihan resmi santri yang terhubung dengan akun Anda (akses lihat saja).
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 min-w-0 sm:max-w-sm">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#C6A66B]"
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
                className="luxury-input py-2 pl-9 pr-3 text-xs"
              />
            </div>

            <div className="flex flex-wrap sm:inline-flex items-center gap-1 rounded-xl border border-[#E5DCCB] bg-[#F2ECE0] p-1 w-full sm:w-auto dark:border-[#C6A66B]/20 dark:bg-[#0B261F]">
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
                  className={`flex-1 sm:flex-initial whitespace-nowrap rounded-lg px-3 py-1.5 text-center text-xs font-bold transition-colors ${
                    statusFilter === item.id
                      ? 'bg-[#123D32] text-[#FFFDF8] shadow-xs dark:bg-[#194B3C] dark:text-[#C6A66B]'
                      : 'text-[#5A5C52] hover:text-[#123D32] dark:text-[#C9C2B0] dark:hover:text-[#F8F5ED]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {loading ? (
          <div className="p-4 sm:p-6 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="luxury-skeleton h-16 rounded-xl" />
            ))}
          </div>
        ) : anakList.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm font-bold text-[#123D32] dark:text-[#F8F5ED]">
              Akun wali Anda belum terhubung ke data santri di database.
            </p>
            <p className="text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
              Silakan hubungkan akun menggunakan Nomor Induk Santri dan Kode Verifikasi Pondok dari menu Beranda Wali.
            </p>
            <button
              type="button"
              onClick={() => onBack('wali-dashboard')}
              className="luxury-btn-emerald inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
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
          <div className="divide-y divide-[#E5DCCB]/70 dark:divide-[#C6A66B]/15">
            {paginated.map((t) => {
              const sisa = Number(t.sisa_nominal);
              const nominalTagihan = Number(t.nominal_tagihan);
              const sudahDibayar = Math.max(0, nominalTagihan - sisa);
              const overdue = isPastDueDate(t);

              return (
                <div
                  key={t.id}
                  className="flex flex-col gap-3 p-4 sm:p-5 sm:flex-row sm:items-center sm:justify-between hover:bg-[#F2ECE0]/45 transition-colors dark:hover:bg-[#16473A]/35"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#194B3C] dark:text-[#C6A66B]">
                      {t.nama_santri} ·{' '}
                      <span className="tabular-nums">{t.nomor_induk}</span>
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-[#252822] dark:text-[#F8F5ED]">
                      {t.jenis_tagihan}
                    </p>
                    <p className="text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                      {t.keterangan}
                    </p>
                    <p className="mt-1 text-xs text-[#5A5C52] tabular-nums dark:text-[#C9C2B0]">
                      Total tagihan {formatRupiah(nominalTagihan)} · Sudah dibayar{' '}
                      {formatRupiah(sudahDibayar)} · Batas bayar{' '}
                      {formatTanggalIndonesia(t.batas_pembayaran)}
                    </p>
                  </div>

                  <div className="flex flex-row sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0 pt-1 sm:pt-0">
                    <div className="sm:text-right">
                      <p className="text-lg font-bold text-[#123D32] tabular-nums dark:text-[#F8F5ED]">
                        {t.status_lunas === 'lunas' || sisa === 0
                          ? 'Rp0'
                          : formatRupiah(sisa)}
                      </p>
                      {t.status_lunas === 'lunas' || sisa === 0 ? (
                        <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-bold text-[#194B3C] dark:text-[#C6A66B]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Lunas</span>
                        </p>
                      ) : overdue ? (
                        <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-bold text-[#762F3B] dark:text-[#F8F5ED]">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span>Lewat batas pembayaran</span>
                        </p>
                      ) : (
                        <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-bold text-[#7A5D24] dark:text-[#C6A66B]">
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
                      className="luxury-btn-outline inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap"
                    >
                      <Eye className="h-3.5 w-3.5 text-[#C6A66B]" />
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
                <div className="luxury-surface-soft rounded-xl p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-[#123D32] dark:text-[#F8F5ED]">
                        {selectedTunggakan.jenis_tagihan}
                      </p>
                      <p className="mt-0.5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                        {selectedTunggakan.keterangan}
                      </p>
                    </div>
                    <span className="text-base font-bold text-[#123D32] tabular-nums dark:text-[#C6A66B]">
                      {sisa === 0 ? 'Rp0' : formatRupiah(sisa)}
                    </span>
                  </div>

                  <div className="mt-3">
                    <div className="flex items-center justify-between text-[11px] text-[#5A5C52] dark:text-[#C9C2B0]">
                      <span>Progres Pelunasan</span>
                      <span className="font-bold tabular-nums">{persen}%</span>
                    </div>
                    <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-[#E5DCCB] dark:bg-[#0B261F]">
                      <motion.div
                        initial={
                          shouldReduceMotion ? { width: `${persen}%` } : { width: '0%' }
                        }
                        animate={{ width: `${persen}%` }}
                        transition={
                          shouldReduceMotion
                            ? { duration: 0 }
                            : { duration: 0.7, ease: [0.22, 1, 0.36, 1] }
                        }
                        className="h-full bg-gradient-to-r from-[#123D32] to-[#C6A66B]"
                      />
                    </div>
                  </div>
                </div>

                <dl className="divide-y divide-[#E5DCCB]/70 text-xs dark:divide-[#C6A66B]/15">
                  <div className="flex justify-between gap-4 py-2.5">
                    <dt className="text-[#5A5C52] dark:text-[#C9C2B0]">
                      Total Tagihan
                    </dt>
                    <dd className="font-bold text-[#252822] tabular-nums dark:text-[#F8F5ED]">
                      {formatRupiah(total)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 py-2.5">
                    <dt className="text-[#5A5C52] dark:text-[#C9C2B0]">
                      Sudah Dibayar
                    </dt>
                    <dd className="font-bold text-[#194B3C] tabular-nums dark:text-[#C6A66B]">
                      {formatRupiah(dibayar)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 py-2.5">
                    <dt className="text-[#5A5C52] dark:text-[#C9C2B0]">
                      Sisa Tagihan
                    </dt>
                    <dd className="font-bold text-[#762F3B] tabular-nums dark:text-[#C6A66B]">
                      {formatRupiah(sisa)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 py-2.5">
                    <dt className="text-[#5A5C52] dark:text-[#C9C2B0]">
                      Batas Pembayaran
                    </dt>
                    <dd className="tabular-nums text-[#252822] dark:text-[#F8F5ED]">
                      {formatTanggalIndonesia(
                        selectedTunggakan.batas_pembayaran
                      )}
                    </dd>
                  </div>
                </dl>

                <div className="rounded-xl border border-[#C6A66B]/45 bg-[#123D32] p-4 text-xs text-[#FFFDF8]">
                  <p className="font-bold text-[#C6A66B]">
                    Cara Pembayaran Administrasi
                  </p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[#E5DCCB]">
                    <li>
                      <strong>Virtual Account BSI:</strong> Transfer menggunakan
                      nomor induk santri{' '}
                      <span className="font-bold tabular-nums text-[#FFFDF8]">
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

                <div className="flex justify-end border-t border-[#E5DCCB] pt-4 dark:border-[#C6A66B]/20">
                  <button
                    type="button"
                    onClick={() => setSelectedTunggakan(null)}
                    className="luxury-btn-emerald rounded-xl px-4 py-2 text-xs font-bold"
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
