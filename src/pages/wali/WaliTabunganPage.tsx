import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Eye,
  Wallet,
} from 'lucide-react';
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
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                  a.id === selectedAnak.id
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

      {loading ? (
        <div className="h-48 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
      ) : !selectedAnak ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center space-y-3 dark:border-slate-800 dark:bg-slate-900">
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
      ) : (
        <>
          <section className="min-w-0 overflow-hidden rounded-xl border border-emerald-200 bg-white p-4 sm:p-6 dark:border-emerald-900/60 dark:bg-slate-900">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Saldo Tabungan Terakhir — {selectedAnak.nama_santri} (
                  <span className="font-mono">{selectedAnak.nomor_induk}</span>)
                </p>
                <p className="mt-2 font-mono text-2xl sm:text-3xl font-bold text-emerald-800 tabular-nums dark:text-emerald-400">
                  {formatRupiah(Number(selectedAnak.saldo_tabungan))}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {selectedAnak.terakhir_tabungan
                    ? `Transaksi terakhir: ${formatTanggalIndonesia(selectedAnak.terakhir_tabungan)}`
                    : 'Belum ada transaksi setoran atau penarikan.'}
                </p>
              </div>
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                <Wallet className="h-6 w-6" aria-hidden="true" />
              </div>
            </div>
          </section>

          <section
            id="riwayat-tabungan-section"
            className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex flex-col gap-3 border-b border-slate-200 px-4 sm:px-5 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Riwayat Setoran &amp; Penarikan Tabungan
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Seluruh pencatatan dilakukan oleh Staf Administrasi (akses lihat saja).
                </p>
              </div>

              <div className="flex flex-wrap sm:inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 w-full sm:w-auto dark:bg-slate-800">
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
                    className={`flex-1 sm:flex-initial rounded-md px-3 py-1.5 text-center text-xs font-medium transition-colors ${
                      jenisFilter === item.id
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Mobile Card View (< md) */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <div className="p-4 space-y-3 animate-pulse">
                  {[1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="h-20 rounded-lg bg-slate-100 dark:bg-slate-800"
                    />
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
                          className={`inline-flex items-center gap-1 text-xs font-semibold ${
                            tx.jenis_transaksi === 'setoran'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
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
                          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                            {tx.keterangan}
                          </p>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono text-sm font-bold text-slate-900 tabular-nums dark:text-white">
                          {tx.jenis_transaksi === 'setoran' ? '+' : '-'}
                          {formatRupiah(Number(tx.nominal))}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                          Saldo {formatRupiah(Number(tx.saldo_baru))}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="tabular-nums">
                        {formatTanggalIndonesia(tx.tanggal_transaksi)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedTx(tx)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Eye className="h-3.5 w-3.5" />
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
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                    <th className="px-5 py-3">Tanggal</th>
                    <th className="px-4 py-3">Keterangan</th>
                    <th className="px-4 py-3 text-right">Nominal</th>
                    <th className="px-4 py-3 text-right">Saldo Akhir</th>
                    <th className="px-5 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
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
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-5 py-3 text-xs text-slate-600 tabular-nums whitespace-nowrap dark:text-slate-400">
                          {formatTanggalIndonesia(tx.tanggal_transaksi)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-medium ${
                              tx.jenis_transaksi === 'setoran'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-amber-700 dark:text-amber-400'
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
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {tx.keterangan}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-medium tabular-nums text-slate-800 dark:text-slate-200">
                          {tx.jenis_transaksi === 'setoran' ? '+' : '-'}
                          {formatRupiah(Number(tx.nominal))}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                          {formatRupiah(Number(tx.saldo_baru))}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedTx(tx)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
                          >
                            <Eye className="h-3.5 w-3.5" />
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
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/60">
              <div className="flex items-center justify-between text-xs">
                <span
                  className={`font-semibold ${
                    selectedTx.jenis_transaksi === 'setoran'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {selectedTx.jenis_transaksi === 'setoran'
                    ? 'Setoran Tabungan'
                    : 'Penarikan Tabungan'}
                </span>
                <span className="tabular-nums text-slate-500 dark:text-slate-400">
                  {formatTanggalIndonesia(selectedTx.tanggal_transaksi)}
                </span>
              </div>
              <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
                {selectedTx.jenis_transaksi === 'setoran' ? '+' : '-'}
                {formatRupiah(Number(selectedTx.nominal))}
              </p>
            </div>

            <dl className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500 dark:text-slate-400">
                  Saldo Sebelumnya
                </dt>
                <dd className="font-mono text-slate-800 tabular-nums dark:text-slate-200">
                  {formatRupiah(Number(selectedTx.saldo_sebelumnya))}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500 dark:text-slate-400">
                  Saldo Akhir
                </dt>
                <dd className="font-mono font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                  {formatRupiah(Number(selectedTx.saldo_baru))}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500 dark:text-slate-400">
                  Keterangan
                </dt>
                <dd className="text-right font-medium text-slate-900 dark:text-slate-100">
                  {selectedTx.keterangan || '-'}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-slate-500 dark:text-slate-400">
                  Petugas Administrasi
                </dt>
                <dd className="text-slate-900 dark:text-slate-100">
                  {selectedTx.nama_petugas || 'Staf Administrasi'}
                </dd>
              </div>
            </dl>

            <div className="flex justify-end border-t border-slate-200 pt-4 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 transition-colors"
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
