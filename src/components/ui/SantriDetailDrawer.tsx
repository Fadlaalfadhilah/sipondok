import { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CreditCard,
  Edit3,
  Phone,
  Wallet,
} from 'lucide-react';
import { useSipondokData } from '../../context/SipondokDataContext';
import type {
  PembayaranRow,
  SantriRow,
  TabunganTxRow,
  TunggakanRow,
} from '../../types/sipondok';
import {
  formatRupiah,
  formatTanggalIndonesia,
  isPastDueDate,
  isValidWhatsAppContact,
} from '../../utils/sipondokLogic';
import { ModalDrawer } from './ModalDrawer';
import { UserAvatar } from './UserAvatar';

export function SantriDetailDrawer() {
  const {
    detailSantriId,
    closeSantriDetail,
    listSantri,
    listTunggakan,
    listPembayaran,
    getTabunganRiwayat,
    navigateWithIntent,
  } = useSipondokData();

  const [santri, setSantri] = useState<SantriRow | null>(null);
  const [tunggakan, setTunggakan] = useState<TunggakanRow[]>([]);
  const [pembayaran, setPembayaran] = useState<PembayaranRow[]>([]);
  const [tabungan, setTabungan] = useState<TabunganTxRow[]>([]);
  const [tab, setTab] = useState<'tunggakan' | 'pembayaran' | 'tabungan'>(
    'tunggakan'
  );
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (detailSantriId === null) {
      setSantri(null);
      return;
    }
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const [allSantri, allTunggakan, allPembayaran, riwayatTabungan] =
          await Promise.all([
            listSantri('', ''),
            listTunggakan(),
            listPembayaran(''),
            getTabunganRiwayat(detailSantriId!),
          ]);
        if (!active) return;
        const found = allSantri.find((s) => s.id === detailSantriId) ?? null;
        setSantri(found);
        setTunggakan(allTunggakan.filter((t) => t.santri_id === detailSantriId));
        setPembayaran(
          allPembayaran.filter((p) => p.santri_id === detailSantriId)
        );
        setTabungan(riwayatTabungan);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [
    detailSantriId,
    listSantri,
    listTunggakan,
    listPembayaran,
    getTabunganRiwayat,
  ]);

  const totalTunggakan = tunggakan
    .filter((t) => t.status_lunas !== 'lunas')
    .reduce((acc, t) => acc + Number(t.sisa_nominal), 0);

  const totalPembayaran = pembayaran
    .filter((p) => p.status_verifikasi === 'sah')
    .reduce((acc, p) => acc + Number(p.nominal), 0);

  const waValid = santri ? isValidWhatsAppContact(santri.no_wa_wali) : true;

  return (
    <ModalDrawer
      open={detailSantriId !== null}
      onClose={closeSantriDetail}
      title={santri ? santri.nama_santri : 'Detail Profil Santri'}
      subtitle={
        santri
          ? `NIS ${santri.nomor_induk} · Kelas ${santri.kelas} · Status ${santri.status_aktif}`
          : 'Memuat data santri...'
      }
      variant="drawer"
    >
      {loading || !santri ? (
        <div className="space-y-4 animate-pulse">
          <div className="h-24 rounded-xl bg-slate-100 dark:bg-slate-800" />
          <div className="h-20 rounded-xl bg-slate-100 dark:bg-slate-800" />
          <div className="h-44 rounded-xl bg-slate-100 dark:bg-slate-800" />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Kartu Profil Santri & Wali */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/50">
            <div className="flex items-start gap-3.5">
              <UserAvatar
                name={santri.nama_santri}
                src={santri.foto_santri}
                seed={santri.nomor_induk}
                size="md"
                alt={`Foto santri ${santri.nama_santri}`}
              />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Wali Santri Penanggung Jawab
                </p>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {santri.nama_wali}
                </p>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                    <Phone className="h-3.5 w-3.5 text-slate-400" />
                    {santri.no_wa_wali}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      waValid
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'font-medium text-rose-600 dark:text-rose-400'
                    }
                  >
                    {waValid ? 'Kontak WA valid' : 'Periksa nomor WA'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {santri.wali_username
                      ? `Akun @${santri.wali_username}`
                      : 'Belum ada akun portal'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 3 Ringkasan Angka */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-3">
            <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Sisa Tunggakan
              </p>
              <p className="mt-1 font-mono text-sm font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                {formatRupiah(totalTunggakan)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Saldo Tabungan
              </p>
              <p className="mt-1 font-mono text-sm font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {formatRupiah(Number(santri.saldo_tabungan))}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Total Bayar Sah
              </p>
              <p className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {formatRupiah(totalPembayaran)}
              </p>
            </div>
          </div>

          {/* Aksi Cepat Navigasi */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                closeSantriDetail();
                navigateWithIntent('santri', { editSantriId: santri.id });
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>Edit Data Santri</span>
            </button>
            <button
              type="button"
              onClick={() => {
                closeSantriDetail();
                navigateWithIntent('pembayaran', { santriId: santri.id });
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-800 whitespace-nowrap"
            >
              <CreditCard className="h-3.5 w-3.5" />
              <span>Catat Pembayaran</span>
            </button>
            <button
              type="button"
              onClick={() => {
                closeSantriDetail();
                navigateWithIntent('tabungan', { santriId: santri.id });
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
            >
              <Wallet className="h-3.5 w-3.5" />
              <span>Kelola Tabungan</span>
            </button>
          </div>

          {/* Tab Riwayat */}
          <div>
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              {(
                [
                  { id: 'tunggakan', label: `Tagihan (${tunggakan.length})` },
                  { id: 'pembayaran', label: `Bayar (${pembayaran.length})` },
                  { id: 'tabungan', label: `Tabungan (${tabungan.length})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`min-w-0 truncate rounded-md px-1.5 py-1.5 text-[11px] sm:text-xs font-medium transition-colors ${
                    tab === t.id
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {tab === 'tunggakan' &&
                (tunggakan.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    Tidak ada catatan tagihan untuk santri ini.
                  </p>
                ) : (
                  tunggakan.map((t) => (
                    <div
                      key={t.id}
                      className="flex items-start justify-between gap-3 p-3.5 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          {t.jenis_tagihan}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400">
                          {t.keterangan} · Batas{' '}
                          {formatTanggalIndonesia(t.batas_pembayaran)}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                          {t.status_lunas === 'lunas'
                            ? 'Lunas'
                            : formatRupiah(Number(t.sisa_nominal))}
                        </p>
                        {isPastDueDate(t) && (
                          <span className="text-rose-600 dark:text-rose-400 font-medium">
                            Lewat batas
                          </span>
                        )}
                      </div>
                    </div>
                  ))
                ))}

              {tab === 'pembayaran' &&
                (pembayaran.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    Belum ada riwayat pembayaran santri ini.
                  </p>
                ) : (
                  pembayaran.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-start justify-between gap-3 p-3.5 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          {p.jenis_pembayaran}
                        </p>
                        <p className="font-mono text-slate-500 dark:text-slate-400">
                          {p.nomor_kuitansi} · {p.metode_pembayaran} ·{' '}
                          {formatTanggalIndonesia(p.tanggal_bayar)}
                        </p>
                      </div>
                      <p className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                        {formatRupiah(Number(p.nominal))}
                      </p>
                    </div>
                  ))
                ))}

              {tab === 'tabungan' &&
                (tabungan.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    Belum ada mutasi tabungan santri ini.
                  </p>
                ) : (
                  tabungan.map((tx) => (
                    <div
                      key={tx.id}
                      className="flex items-start justify-between gap-3 p-3.5 text-xs"
                    >
                      <div>
                        <p
                          className={`inline-flex items-center gap-1 font-semibold ${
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
                        </p>
                        <p className="text-slate-500 dark:text-slate-400">
                          {formatTanggalIndonesia(tx.tanggal_transaksi)} ·{' '}
                          {tx.keterangan || '-'}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                          {tx.jenis_transaksi === 'setoran' ? '+' : '-'}
                          {formatRupiah(Number(tx.nominal))}
                        </p>
                        <p className="font-mono text-slate-400 tabular-nums">
                          Saldo {formatRupiah(Number(tx.saldo_baru))}
                        </p>
                      </div>
                    </div>
                  ))
                ))}
            </div>
          </div>
        </div>
      )}
    </ModalDrawer>
  );
}
