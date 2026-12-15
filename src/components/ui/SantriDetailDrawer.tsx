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
  getStatusVerifikasiLabel,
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
        <div className="space-y-4">
          <div className="luxury-skeleton h-24 rounded-xl" />
          <div className="luxury-skeleton h-20 rounded-xl" />
          <div className="luxury-skeleton h-44 rounded-xl" />
        </div>
      ) : (
        <div className="space-y-6">
          <div className="luxury-surface-soft rounded-xl p-4">
            <div className="flex items-start gap-3.5">
              <UserAvatar
                name={santri.nama_santri}
                src={santri.foto_santri}
                seed={santri.nomor_induk}
                size="md"
                alt={`Foto santri ${santri.nama_santri}`}
              />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#C6A66B]">
                  Wali Santri Penanggung Jawab
                </p>
                <p className="text-sm font-bold text-[#252822] dark:text-[#F8F5ED]">
                  {santri.nama_wali}
                </p>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Phone className="h-3.5 w-3.5 text-[#C6A66B]" />
                    {santri.no_wa_wali}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      waValid
                        ? 'font-semibold text-[#194B3C] dark:text-[#D5EFE4]'
                        : 'font-semibold text-[#762F3B] dark:text-[#E89AA6]'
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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="luxury-card rounded-xl p-3.5">
              <p className="text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                Sisa Tunggakan
              </p>
              <p className="mt-1 text-sm font-bold text-[#762F3B] tabular-nums dark:text-[#E89AA6]">
                {formatRupiah(totalTunggakan)}
              </p>
            </div>
            <div className="luxury-card rounded-xl p-3.5">
              <p className="text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                Saldo Tabungan
              </p>
              <p className="mt-1 text-sm font-bold text-[#123D32] tabular-nums dark:text-[#C6A66B]">
                {formatRupiah(Number(santri.saldo_tabungan))}
              </p>
            </div>
            <div className="luxury-card rounded-xl p-3.5">
              <p className="text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                Total Bayar Sah
              </p>
              <p className="mt-1 text-sm font-bold text-[#252822] tabular-nums dark:text-[#F8F5ED]">
                {formatRupiah(totalPembayaran)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                closeSantriDetail();
                navigateWithIntent('santri', { editSantriId: santri.id });
              }}
              className="luxury-btn-outline inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap"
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
              className="luxury-btn-emerald inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap"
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
              className="luxury-btn-outline inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap"
            >
              <Wallet className="h-3.5 w-3.5" />
              <span>Kelola Tabungan</span>
            </button>
          </div>

          <div>
            <div className="grid grid-cols-3 gap-1 rounded-xl border border-[#E5DCCB] bg-[#F8F5ED] p-1 dark:border-[#C6A66B]/25 dark:bg-[#0B261F]">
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
                  className={`min-w-0 truncate rounded-lg px-2 py-1.5 text-[11px] sm:text-xs font-semibold transition-colors ${
                    tab === t.id
                      ? 'bg-[#123D32] text-[#FFFDF8] shadow-xs dark:bg-[#C6A66B] dark:text-[#123D32]'
                      : 'text-[#5A5C52] hover:text-[#252822] dark:text-[#C9C2B0] dark:hover:text-[#F8F5ED]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="luxury-card mt-4 divide-y divide-[#E5DCCB] rounded-xl dark:divide-[#C6A66B]/20">
              {tab === 'tunggakan' &&
                (tunggakan.length === 0 ? (
                  <p className="p-6 text-center text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                    Tidak ada catatan tagihan untuk santri ini.
                  </p>
                ) : (
                  tunggakan.map((t) => (
                    <div
                      key={t.id}
                      className="flex items-start justify-between gap-3 p-3.5 text-xs"
                    >
                      <div>
                        <p className="font-bold text-[#252822] dark:text-[#F8F5ED]">
                          {t.jenis_tagihan}
                        </p>
                        <p className="text-[#5A5C52] dark:text-[#C9C2B0]">
                          {t.keterangan} · Batas{' '}
                          {formatTanggalIndonesia(t.batas_pembayaran)}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-bold text-[#252822] dark:text-[#F8F5ED] tabular-nums">
                          {t.status_lunas === 'lunas'
                            ? 'Lunas'
                            : formatRupiah(Number(t.sisa_nominal))}
                        </p>
                        {isPastDueDate(t) && (
                          <span className="font-semibold text-[#762F3B] dark:text-[#E89AA6]">
                            Lewat batas
                          </span>
                        )}
                      </div>
                    </div>
                  ))
                ))}

              {tab === 'pembayaran' &&
                (pembayaran.length === 0 ? (
                  <p className="p-6 text-center text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                    Belum ada riwayat pembayaran santri ini.
                  </p>
                ) : (
                  pembayaran.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-start justify-between gap-3 p-3.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-bold text-[#252822] dark:text-[#F8F5ED]">
                            {p.jenis_pembayaran}
                          </p>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              p.status_verifikasi === 'sah'
                                ? 'bg-[#194B3C]/12 text-[#123D32] dark:bg-[#194B3C]/40 dark:text-[#D5EFE4]'
                                : p.status_verifikasi === 'menunggu_verifikasi'
                                  ? 'bg-[#C6A66B]/20 text-[#8B6A2E] dark:text-[#E2C893]'
                                  : 'bg-[#762F3B]/15 text-[#762F3B] dark:text-[#E89AA6]'
                            }`}
                          >
                            {getStatusVerifikasiLabel(p.status_verifikasi)}
                          </span>
                        </div>
                        <p className="text-[#5A5C52] dark:text-[#C9C2B0]">
                          {p.nomor_kuitansi} · {p.metode_pembayaran} ·{' '}
                          {formatTanggalIndonesia(p.tanggal_bayar)}
                        </p>
                        {p.status_verifikasi === 'ditolak' &&
                          p.alasan_penolakan && (
                            <p className="mt-0.5 text-[11px] text-[#762F3B] dark:text-[#E89AA6]">
                              Alasan: {p.alasan_penolakan}
                            </p>
                          )}
                      </div>
                      <p className="font-bold text-[#194B3C] dark:text-[#C6A66B] tabular-nums shrink-0">
                        {formatRupiah(Number(p.nominal))}
                      </p>
                    </div>
                  ))
                ))}

              {tab === 'tabungan' &&
                (tabungan.length === 0 ? (
                  <p className="p-6 text-center text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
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
                          className={`inline-flex items-center gap-1 font-bold ${
                            tx.jenis_transaksi === 'setoran'
                              ? 'text-[#194B3C] dark:text-[#C6A66B]'
                              : 'text-[#762F3B] dark:text-[#E89AA6]'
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
                        <p className="text-[#5A5C52] dark:text-[#C9C2B0]">
                          {formatTanggalIndonesia(tx.tanggal_transaksi)} ·{' '}
                          {tx.keterangan || '-'}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-bold text-[#252822] dark:text-[#F8F5ED] tabular-nums">
                          {tx.jenis_transaksi === 'setoran' ? '+' : '-'}
                          {formatRupiah(Number(tx.nominal))}
                        </p>
                        <p className="text-[#5A5C52] tabular-nums dark:text-[#C9C2B0]">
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
