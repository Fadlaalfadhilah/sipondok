import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Eye,
  Wallet,
} from 'lucide-react';
import { CountUpNumber } from '../../components/ui/CountUpNumber';
import { DataPagination } from '../../components/ui/DataPagination';
import { EmptyState } from '../../components/ui/EmptyState';
import { TableRowsSkeleton } from '../../components/ui/LoadingSkeleton';
import { ModalDrawer } from '../../components/ui/ModalDrawer';
import { useSipondokData } from '../../context/SipondokDataContext';
import type {
  TabunganTxRow,
  WaliAnakSummary,
  WaliRoute,
} from '../../types/sipondok';
import {
  formatRupiah,
  formatTanggalIndonesia,
} from '../../utils/sipondokLogic';

interface WaliTabunganPageProps {
  onBack: (route: WaliRoute) => void;
}

const PAGE_SIZE = 6;

export function WaliTabunganPage({ onBack }: WaliTabunganPageProps) {
  const {
    getWaliAnak,
    getWaliTabungan,
    selectedWaliSantriId,
    setSelectedWaliSantriId,
    routeIntent,
    clearRouteIntent,
  } = useSipondokData();
  const [anakList, setAnakList] = useState<WaliAnakSummary[]>([]);
  const [riwayat, setRiwayat] = useState<TabunganTxRow[]>([]);
  const [selectedSantriId, setSelectedSantriId] = useState<number | null>(
    selectedWaliSantriId
  );
  const [selectedTx, setSelectedTx] = useState<TabunganTxRow | null>(null);
  const [jenisFilter, setJenisFilter] = useState<
    'semua' | 'setoran' | 'penarikan'
  >('semua');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setErrorMsg('');
      try {
        const [anakRows, tabunganRows] = await Promise.all([
          getWaliAnak(),
          getWaliTabungan(),
        ]);
        if (!active) return;
        setAnakList(anakRows);
        setRiwayat(tabunganRows);
        if (anakRows.length > 0) {
          const preferred =
            selectedWaliSantriId &&
            anakRows.some((a) => a.id === selectedWaliSantriId)
              ? selectedWaliSantriId
              : anakRows[0].id;
          setSelectedSantriId(preferred);
        }
      } catch (err) {
        if (active) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Gagal memuat saldo dan riwayat tabungan anak.'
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
  }, [getWaliAnak, getWaliTabungan, selectedWaliSantriId]);

  useEffect(() => {
    if (!loading && routeIntent?.waliTabunganFocus) {
      clearRouteIntent();
      window.setTimeout(() => {
        document
          .getElementById('riwayat-tabungan-section')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  }, [loading, routeIntent, clearRouteIntent]);

  const selectedAnak =
    anakList.find((a) => a.id === selectedSantriId) ?? anakList[0] ?? null;

  const transaksiAnak = (
    selectedAnak
      ? riwayat.filter((tx) => tx.santri_id === selectedAnak.id)
      : riwayat
  ).filter((tx) => jenisFilter === 'semua' || tx.jenis_transaksi === jenisFilter);

  const totalPages = Math.max(1, Math.ceil(transaksiAnak.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = transaksiAnak.slice(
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

        {anakList.length > 1 && selectedAnak && (
          <div className="flex flex-wrap items-center gap-2">
            {anakList.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => {
                  setSelectedSantriId(a.id);
                  setSelectedWaliSantriId(a.id);
                  setPage(1);
                }}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  a.id === selectedAnak.id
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

      {loading ? (
        <div className="luxury-skeleton h-48 rounded-2xl border border-[#E5DCCB] dark:border-[#C6A66B]/20" />
      ) : !selectedAnak ? (
        <div className="luxury-card rounded-2xl p-8 text-center space-y-3">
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
      ) : (
        <>
          <section className="rounded-2xl border border-[#C6A66B]/45 bg-[#123D32] p-5 sm:p-6 text-[#FFFDF8] shadow-sm">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-[#C6A66B]">
                  Saldo Tabungan Terakhir — {selectedAnak.nama_santri} (
                  <span className="tabular-nums">{selectedAnak.nomor_induk}</span>)
                </p>
                <p className="mt-2 text-3xl sm:text-4xl font-bold text-[#FFFDF8] tabular-nums">
                  <CountUpNumber
                    value={Number(selectedAnak.saldo_tabungan)}
                    format="rupiah"
                  />
                </p>
                <p className="mt-1.5 text-xs text-[#E5DCCB]">
                  {selectedAnak.terakhir_tabungan
                    ? `Transaksi terakhir: ${formatTanggalIndonesia(selectedAnak.terakhir_tabungan)}`
                    : 'Belum ada transaksi setoran atau penarikan.'}
                </p>
              </div>
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#0B261F] border border-[#C6A66B]/45 text-[#C6A66B]">
                <Wallet className="h-7 w-7" aria-hidden="true" />
              </div>
            </div>
          </section>

          <section
            id="riwayat-tabungan-section"
            className="luxury-card min-w-0 overflow-hidden rounded-2xl"
          >
            <div className="flex flex-col gap-3 border-b border-[#E5DCCB] px-5 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-[#C6A66B]/20">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-[#123D32] dark:text-[#F8F5ED]">
                  Riwayat Setoran &amp; Penarikan Tabungan
                </h2>
                <p className="mt-0.5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                  Seluruh pencatatan dilakukan oleh Staf Administrasi (akses lihat saja).
                </p>
              </div>

              <div className="flex flex-wrap sm:inline-flex items-center gap-1 rounded-xl border border-[#E5DCCB] bg-[#F2ECE0] p-1 w-full sm:w-auto dark:border-[#C6A66B]/20 dark:bg-[#0B261F]">
                {(
                  [
                    { id: 'semua', label: 'Semua' },
                    { id: 'setoran', label: 'Setoran' },
                    { id: 'penarikan', label: 'Penarikan' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setJenisFilter(item.id);
                      setPage(1);
                    }}
                    className={`flex-1 sm:flex-initial rounded-lg px-3 py-1.5 text-center text-xs font-bold transition-colors ${
                      jenisFilter === item.id
                        ? 'bg-[#123D32] text-[#FFFDF8] shadow-xs dark:bg-[#194B3C] dark:text-[#C6A66B]'
                        : 'text-[#5A5C52] hover:text-[#123D32] dark:text-[#C9C2B0] dark:hover:text-[#F8F5ED]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Mobile Card View (< md) */}
            <div className="md:hidden divide-y divide-[#E5DCCB]/70 dark:divide-[#C6A66B]/15">
              {loading ? (
                <div className="p-4 space-y-3">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="luxury-skeleton h-20 rounded-xl" />
                  ))}
                </div>
              ) : paginated.length === 0 ? (
                <EmptyState
                  icon={Wallet}
                  title="Belum ada transaksi tabungan"
                  description="Mutasi setoran maupun penarikan uang saku putra Anda akan muncul di sini."
                />
              ) : (
                paginated.map((tx) => (
                  <div key={tx.id} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-bold ${
                            tx.jenis_transaksi === 'setoran'
                              ? 'text-[#194B3C] dark:text-[#C6A66B]'
                              : 'text-[#762F3B] dark:text-[#E5DCCB]'
                          }`}
                        >
                          {tx.jenis_transaksi === 'setoran' ? (
                            <ArrowDownLeft className="h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                          )}
                          {tx.jenis_transaksi === 'setoran'
                            ? 'Setoran'
                            : 'Penarikan'}
                        </span>
                        {tx.keterangan && (
                          <p className="mt-0.5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                            {tx.keterangan}
                          </p>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-bold text-[#123D32] tabular-nums dark:text-[#F8F5ED]">
                          {tx.jenis_transaksi === 'setoran' ? '+' : '-'}
                          {formatRupiah(Number(tx.nominal))}
                        </p>
                        <p className="text-[11px] text-[#5A5C52] tabular-nums dark:text-[#C9C2B0]">
                          Saldo {formatRupiah(Number(tx.saldo_baru))}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                      <span className="tabular-nums">
                        {formatTanggalIndonesia(tx.tanggal_transaksi)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedTx(tx)}
                        className="luxury-btn-outline inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold"
                      >
                        <Eye className="h-3.5 w-3.5 text-[#C6A66B]" />
                        <span>Detail</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E5DCCB] bg-[#F2ECE0]/80 text-[11px] font-bold uppercase tracking-wider text-[#123D32] dark:border-[#C6A66B]/20 dark:bg-[#0B261F] dark:text-[#C6A66B]">
                    <th className="px-5 py-3.5">Tanggal</th>
                    <th className="px-4 py-3.5">Keterangan</th>
                    <th className="px-4 py-3.5 text-right">Nominal</th>
                    <th className="px-4 py-3.5 text-right">Saldo Akhir</th>
                    <th className="px-5 py-3.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5DCCB]/70 dark:divide-[#C6A66B]/15">
                  {loading ? (
                    <TableRowsSkeleton rows={4} columns={5} />
                  ) : paginated.length === 0 ? (
                    <tr>
                      <td colSpan={5}>
                        <EmptyState
                          icon={Wallet}
                          title="Belum ada transaksi tabungan"
                          description="Mutasi setoran maupun penarikan uang saku putra Anda akan muncul di sini."
                        />
                      </td>
                    </tr>
                  ) : (
                    paginated.map((tx) => (
                      <tr
                        key={tx.id}
                        className="hover:bg-[#F2ECE0]/45 transition-colors dark:hover:bg-[#16473A]/35"
                      >
                        <td className="px-5 py-3.5 text-xs text-[#5A5C52] tabular-nums whitespace-nowrap dark:text-[#C9C2B0]">
                          {formatTanggalIndonesia(tx.tanggal_transaksi)}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-bold ${
                              tx.jenis_transaksi === 'setoran'
                                ? 'text-[#194B3C] dark:text-[#C6A66B]'
                                : 'text-[#762F3B] dark:text-[#F8F5ED]'
                            }`}
                          >
                            {tx.jenis_transaksi === 'setoran' ? (
                              <ArrowDownLeft className="h-3.5 w-3.5" />
                            ) : (
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            )}
                            {tx.jenis_transaksi === 'setoran'
                              ? 'Setoran'
                              : 'Penarikan'}
                          </span>
                          {tx.keterangan && (
                            <p className="text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                              {tx.keterangan}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right font-bold tabular-nums text-[#252822] dark:text-[#F8F5ED]">
                          {tx.jenis_transaksi === 'setoran' ? '+' : '-'}
                          {formatRupiah(Number(tx.nominal))}
                        </td>
                        <td className="px-4 py-3.5 text-right font-bold text-[#123D32] tabular-nums dark:text-[#C6A66B]">
                          {formatRupiah(Number(tx.saldo_baru))}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedTx(tx)}
                            className="luxury-btn-outline inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold whitespace-nowrap"
                          >
                            <Eye className="h-3.5 w-3.5 text-[#C6A66B]" />
                            <span>Detail</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <DataPagination
              page={currentPage}
              pageSize={PAGE_SIZE}
              totalItems={transaksiAnak.length}
              onPageChange={setPage}
            />
          </section>
        </>
      )}

      <ModalDrawer
        open={selectedTx !== null}
        onClose={() => setSelectedTx(null)}
        title="Detail Mutasi Tabungan Anak"
        subtitle={
          selectedAnak
            ? `${selectedAnak.nama_santri} (${selectedAnak.nomor_induk})`
            : undefined
        }
        variant="modal"
      >
        {selectedTx && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#C6A66B]/45 bg-[#123D32] p-4 text-[#FFFDF8]">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold uppercase tracking-wider text-[#C6A66B]">
                  {selectedTx.jenis_transaksi === 'setoran'
                    ? 'Setoran Tabungan'
                    : 'Penarikan Tabungan'}
                </span>
                <span className="tabular-nums text-[#E5DCCB]">
                  {formatTanggalIndonesia(selectedTx.tanggal_transaksi)}
                </span>
              </div>
              <p className="mt-1.5 text-2xl font-bold text-[#FFFDF8] tabular-nums">
                {selectedTx.jenis_transaksi === 'setoran' ? '+' : '-'}
                {formatRupiah(Number(selectedTx.nominal))}
              </p>
            </div>

            <dl className="divide-y divide-[#E5DCCB]/70 text-xs dark:divide-[#C6A66B]/15">
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#5A5C52] dark:text-[#C9C2B0]">
                  Saldo Sebelumnya
                </dt>
                <dd className="text-[#252822] tabular-nums dark:text-[#F8F5ED]">
                  {formatRupiah(Number(selectedTx.saldo_sebelumnya))}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#5A5C52] dark:text-[#C9C2B0]">
                  Saldo Akhir
                </dt>
                <dd className="font-bold text-[#123D32] tabular-nums dark:text-[#C6A66B]">
                  {formatRupiah(Number(selectedTx.saldo_baru))}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#5A5C52] dark:text-[#C9C2B0]">
                  Keterangan
                </dt>
                <dd className="text-right font-bold text-[#252822] dark:text-[#F8F5ED]">
                  {selectedTx.keterangan || '-'}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#5A5C52] dark:text-[#C9C2B0]">
                  Petugas Administrasi
                </dt>
                <dd className="text-[#252822] dark:text-[#F8F5ED]">
                  {selectedTx.nama_petugas || 'Staf Administrasi'}
                </dd>
              </div>
            </dl>

            <div className="flex justify-end border-t border-[#E5DCCB] pt-4 dark:border-[#C6A66B]/20">
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                className="luxury-btn-emerald rounded-xl px-4 py-2 text-xs font-bold"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </ModalDrawer>
    </div>
  );
}
