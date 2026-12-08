import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  CheckCircle2,
  FileSpreadsheet,
  Megaphone,
  ReceiptText,
  Wallet,
} from 'lucide-react';
import { useSipondokData } from '../../context/SipondokDataContext';
import { supabase } from '../../lib/supabase';
import type {
  JenisTagihan,
  JenisTransaksiTabungan,
  MetodePembayaran,
  PembayaranRow,
  PengumumanPondok,
  StatusLunas,
  StatusPengiriman,
  StatusVerifikasi,
  TabunganTxRow,
  TunggakanRow,
} from '../../types/sipondok';
import {
  buildWaliLoginNotifications,
  formatTanggalIndonesia,
  formatWaktuIndonesia,
  type WaliLoginNotification,
} from '../../utils/sipondokLogic';
import { Button } from '../ui/button';
import { ModalDrawer } from '../ui/ModalDrawer';

function withTimeout<T>(promise: PromiseLike<T>, ms = 8000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error('Permintaan ke Supabase melebihi batas waktu.'));
    }, ms);
    Promise.resolve(promise).then(
      (val) => {
        window.clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function getWaliNotifIcon(item: WaliLoginNotification) {
  switch (item.category) {
    case 'Pengumuman Pondok':
      return Megaphone;
    case 'Informasi Tagihan':
      return item.isUrgent ? AlertTriangle : FileSpreadsheet;
    case 'Pembayaran Terbaru':
      return item.isUrgent ? AlertTriangle : ReceiptText;
    case 'Mutasi Tabungan':
      return Wallet;
    default:
      return CheckCircle2;
  }
}

function getWaliNotifStyles(item: WaliLoginNotification) {
  if (item.isUrgent) {
    return {
      card: 'border-[#762F3B]/45 bg-[#762F3B]/[0.05] hover:border-[#762F3B]/75 hover:bg-[#762F3B]/[0.09] dark:bg-[#762F3B]/15 dark:hover:bg-[#762F3B]/25',
      badge: 'border border-[#762F3B]/40 bg-[#762F3B] text-[#FFFDF8]',
      iconBox:
        'border border-[#762F3B]/35 bg-[#762F3B]/12 text-[#762F3B] dark:text-[#F0ABB6]',
      amount: 'text-[#762F3B] dark:text-[#F0ABB6]',
    };
  }
  if (item.category === 'Pengumuman Pondok') {
    return {
      card: 'border-[#C6A66B]/55 bg-[#C6A66B]/[0.08] hover:border-[#C6A66B] hover:bg-[#C6A66B]/[0.14] dark:bg-[#C6A66B]/10',
      badge:
        'border border-[#C6A66B]/60 bg-[#C6A66B]/20 text-[#252822] dark:text-[#F8F5ED]',
      iconBox:
        'border border-[#C6A66B]/45 bg-[#C6A66B]/15 text-[#8B6A2E] dark:text-[#E2C893]',
      amount: 'text-[#8B6A2E] dark:text-[#E2C893]',
    };
  }
  return {
    card: 'border-border bg-background/70 hover:border-[#194B3C]/45 hover:bg-secondary/50',
    badge:
      'border border-[#194B3C]/30 bg-[#194B3C]/10 text-[#123D32] dark:border-[#C6A66B]/30 dark:bg-[#194B3C]/40 dark:text-[#E5DCCB]',
    iconBox:
      'border border-[#194B3C]/25 bg-[#194B3C]/10 text-[#123D32] dark:text-[#C6A66B]',
    amount: 'text-primary',
  };
}

export function WaliLoginNotificationsModal() {
  const {
    user,
    showWaliLoginNotif,
    dismissWaliLoginNotif,
    setActiveRoute,
    navigateWithIntent,
  } = useSipondokData();

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [reloadTick, setReloadTick] = useState(0);
  const [announcements, setAnnouncements] = useState<PengumumanPondok[]>([]);
  const [tunggakan, setTunggakan] = useState<TunggakanRow[]>([]);
  const [pembayaran, setPembayaran] = useState<PembayaranRow[]>([]);
  const [tabungan, setTabungan] = useState<TabunganTxRow[]>([]);

  const open = Boolean(showWaliLoginNotif && user?.role === 'wali_santri');

  useEffect(() => {
    if (!open || !user || user.role !== 'wali_santri') return;

    const client = supabase;
    if (!client) {
      setErrorMsg('Konfigurasi Supabase belum tersedia.');
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setErrorMsg('');

    async function fetchWaliNotifications() {
      if (!client || !user || user.role !== 'wali_santri') return;

      // 1. Ambil pengumuman umum dari Admin + daftar santri milik wali ini saja (RLS + filter wali_user_id)
      //    CATATAN PRIVASI: Jangan pernah mengambil tabel pengajuan_wali_santri (khusus Admin).
      const [annRes, santriRes] = await Promise.all([
        withTimeout(
          client
            .from('pengumuman')
            .select('id, tanggal, judul, isi, kategori, created_at')
            .order('created_at', { ascending: false })
            .order('id', { ascending: false })
            .limit(12)
        ),
        withTimeout(
          client
            .from('santri')
            .select('id, nama_santri, nomor_induk, kelas')
            .eq('wali_user_id', user.id)
        ),
      ]);

      if (!active) return;

      if (annRes.error && santriRes.error) {
        throw new Error(
          annRes.error.message ||
            santriRes.error.message ||
            'Gagal mengambil informasi terbaru dari Supabase.'
        );
      }

      const mappedAnn: PengumumanPondok[] = (annRes.data ?? []).map((row) => ({
        id: String(row.id),
        tanggal: String(row.tanggal ?? '').slice(0, 10),
        judul: String(row.judul ?? ''),
        isi: String(row.isi ?? ''),
        kategori: (row.kategori ?? 'Informasi') as PengumumanPondok['kategori'],
        created_at:
          typeof row.created_at === 'string' ? row.created_at : undefined,
      }));

      const ownedSantri = (santriRes.data ?? []).map((s) => ({
        id: Number(s.id),
        nama_santri: String(s.nama_santri ?? ''),
        nomor_induk: String(s.nomor_induk ?? ''),
        kelas: String(s.kelas ?? ''),
      }));
      const ownedIds = ownedSantri.map((s) => s.id);
      const santriMap = new Map(ownedSantri.map((s) => [s.id, s]));

      let mappedTag: TunggakanRow[] = [];
      let mappedPay: PembayaranRow[] = [];
      let mappedTab: TabunganTxRow[] = [];

      // 2. Data pribadi (tagihan, pembayaran, tabungan) hanya diambil untuk santri milik wali yang login
      if (ownedIds.length > 0) {
        const [tagRes, payRes, tabRes] = await Promise.all([
          withTimeout(
            client
              .from('data_tunggakan')
              .select(
                'id, santri_id, jenis_tagihan, keterangan, nominal_tagihan, sisa_nominal, batas_pembayaran, status_lunas, status_pengiriman, terakhir_dikirim, created_at, updated_at'
              )
              .in('santri_id', ownedIds)
              .neq('status_lunas', 'lunas')
              .order('updated_at', { ascending: false })
              .order('id', { ascending: false })
              .limit(12)
          ),
          withTimeout(
            client
              .from('data_pembayaran')
              .select(
                'id, nomor_kuitansi, santri_id, tunggakan_id, jenis_pembayaran, metode_pembayaran, nominal, tanggal_bayar, status_verifikasi, alasan_penolakan, dicatat_oleh, created_at'
              )
              .in('santri_id', ownedIds)
              .order('created_at', { ascending: false })
              .order('id', { ascending: false })
              .limit(12)
          ),
          withTimeout(
            client
              .from('data_tabungan')
              .select(
                'id, santri_id, jenis_transaksi, nominal, saldo_sebelumnya, saldo_baru, tanggal_transaksi, keterangan, dicatat_oleh, created_at'
              )
              .in('santri_id', ownedIds)
              .order('created_at', { ascending: false })
              .order('id', { ascending: false })
              .limit(10)
          ),
        ]);

        if (!active) return;

        mappedTag = (tagRes.data ?? []).map((row) => {
          const info = santriMap.get(Number(row.santri_id));
          return {
            id: Number(row.id),
            santri_id: Number(row.santri_id),
            jenis_tagihan: row.jenis_tagihan as JenisTagihan,
            keterangan: String(row.keterangan ?? ''),
            nominal_tagihan: Number(row.nominal_tagihan ?? 0),
            sisa_nominal: Number(row.sisa_nominal ?? 0),
            batas_pembayaran: String(row.batas_pembayaran ?? '').slice(0, 10),
            status_lunas: row.status_lunas as StatusLunas,
            status_pengiriman: row.status_pengiriman as StatusPengiriman,
            terakhir_dikirim: row.terakhir_dikirim
              ? String(row.terakhir_dikirim).slice(0, 10)
              : null,
            nomor_induk: info?.nomor_induk ?? '',
            nama_santri: info?.nama_santri ?? `Santri #${row.santri_id}`,
            kelas: info?.kelas ?? '',
            created_at:
              typeof row.created_at === 'string' ? row.created_at : undefined,
            updated_at:
              typeof row.updated_at === 'string' ? row.updated_at : undefined,
          };
        });

        mappedPay = (payRes.data ?? []).map((row) => {
          const info = santriMap.get(Number(row.santri_id));
          return {
            id: Number(row.id),
            nomor_kuitansi: String(row.nomor_kuitansi ?? ''),
            santri_id: Number(row.santri_id),
            tunggakan_id: row.tunggakan_id ? Number(row.tunggakan_id) : null,
            jenis_pembayaran: String(row.jenis_pembayaran ?? ''),
            metode_pembayaran: row.metode_pembayaran as MetodePembayaran,
            nominal: Number(row.nominal ?? 0),
            tanggal_bayar: String(row.tanggal_bayar ?? '').slice(0, 10),
            status_verifikasi: row.status_verifikasi as StatusVerifikasi,
            alasan_penolakan: row.alasan_penolakan
              ? String(row.alasan_penolakan)
              : null,
            dicatat_oleh: String(row.dicatat_oleh ?? ''),
            nomor_induk: info?.nomor_induk ?? '',
            nama_santri: info?.nama_santri ?? `Santri #${row.santri_id}`,
            kelas: info?.kelas ?? '',
            created_at: String(row.created_at ?? ''),
          };
        });

        mappedTab = (tabRes.data ?? []).map((row) => {
          const info = santriMap.get(Number(row.santri_id));
          return {
            id: Number(row.id),
            santri_id: Number(row.santri_id),
            jenis_transaksi: row.jenis_transaksi as JenisTransaksiTabungan,
            nominal: Number(row.nominal ?? 0),
            saldo_sebelumnya: Number(row.saldo_sebelumnya ?? 0),
            saldo_baru: Number(row.saldo_baru ?? 0),
            tanggal_transaksi: String(row.tanggal_transaksi ?? '').slice(0, 10),
            keterangan: row.keterangan ? String(row.keterangan) : null,
            dicatat_oleh: String(row.dicatat_oleh ?? ''),
            nomor_induk: info?.nomor_induk ?? '',
            nama_santri: info?.nama_santri ?? `Santri #${row.santri_id}`,
            kelas: info?.kelas ?? '',
            created_at:
              typeof row.created_at === 'string' ? row.created_at : undefined,
          };
        });
      }

      setAnnouncements(mappedAnn);
      setTunggakan(mappedTag);
      setPembayaran(mappedPay);
      setTabungan(mappedTab);
    }

    void fetchWaliNotifications()
      .catch((err) => {
        if (!active) return;
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Gagal memuat informasi terbaru dari Admin pondok.'
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open, user?.id, user?.role, reloadTick]);

  const notifications = useMemo(
    () =>
      buildWaliLoginNotifications({
        pengumuman: announcements,
        tunggakan,
        pembayaran,
        tabungan,
      }),
    [announcements, tunggakan, pembayaran, tabungan]
  );

  const counts = useMemo(() => {
    let pengumumanCount = 0;
    let tagihanCount = 0;
    let keuanganCount = 0;
    for (const item of notifications) {
      if (item.category === 'Pengumuman Pondok') pengumumanCount += 1;
      else if (item.category === 'Informasi Tagihan') tagihanCount += 1;
      else keuanganCount += 1;
    }
    return { pengumumanCount, tagihanCount, keuanganCount };
  }, [notifications]);

  function handleSelectNotification(item: WaliLoginNotification) {
    dismissWaliLoginNotif();
    if (item.category === 'Pengumuman Pondok') {
      navigateWithIntent('wali-dashboard', { openPengumumanModal: true });
      return;
    }
    setActiveRoute(item.route);
  }

  function handleLihatSemua() {
    dismissWaliLoginNotif();
    navigateWithIntent('wali-dashboard', { openPengumumanModal: true });
  }

  return (
    <ModalDrawer
      open={open}
      onClose={dismissWaliLoginNotif}
      variant="modal"
      size="md"
      title="Notifikasi Terbaru dari Admin"
      subtitle="Pengumuman pondok, pengingat tagihan, dan pembaruan keuangan putra Anda."
    >
      <div className="space-y-3">
        {/* Ringkasan Informasi dari Admin — tidak pernah menampilkan tanda strip */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-lg border border-[#C6A66B]/45 bg-[#C6A66B]/[0.1] px-2 py-1.5 text-center">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#8B6A2E] dark:text-[#E2C893]">
              Pengumuman
            </p>
            <div className="mt-0.5 text-base font-bold tabular-nums text-foreground">
              {loading ? (
                <>
                  <span className="sr-only">Memuat</span>
                  <span
                    aria-hidden="true"
                    className="mx-auto my-1 block h-4 w-7 animate-pulse rounded bg-muted"
                  />
                </>
              ) : (
                counts.pengumumanCount
              )}
            </div>
          </div>
          <div className="rounded-lg border border-[#762F3B]/35 bg-[#762F3B]/[0.07] px-2 py-1.5 text-center">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#762F3B] dark:text-[#F0ABB6]">
              Tagihan Aktif
            </p>
            <div className="mt-0.5 text-base font-bold tabular-nums text-foreground">
              {loading ? (
                <>
                  <span className="sr-only">Memuat</span>
                  <span
                    aria-hidden="true"
                    className="mx-auto my-1 block h-4 w-7 animate-pulse rounded bg-muted"
                  />
                </>
              ) : (
                counts.tagihanCount
              )}
            </div>
          </div>
          <div className="rounded-lg border border-[#194B3C]/30 bg-[#194B3C]/[0.07] px-2 py-1.5 text-center dark:border-[#C6A66B]/30 dark:bg-[#194B3C]/25">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#123D32] dark:text-[#C6A66B]">
              Info Keuangan
            </p>
            <div className="mt-0.5 text-base font-bold tabular-nums text-foreground">
              {loading ? (
                <>
                  <span className="sr-only">Memuat</span>
                  <span
                    aria-hidden="true"
                    className="mx-auto my-1 block h-4 w-7 animate-pulse rounded bg-muted"
                  />
                </>
              ) : (
                counts.keuanganCount
              )}
            </div>
          </div>
        </div>

        {/* Daftar Informasi Terbaru */}
        {loading ? (
          <div className="space-y-2 py-1">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="h-16 animate-pulse rounded-lg border border-border bg-secondary/40"
              />
            ))}
          </div>
        ) : errorMsg ? (
          <div className="space-y-2.5 rounded-lg border border-[#762F3B]/40 bg-[#762F3B]/10 p-3.5 text-xs text-[#762F3B] dark:text-[#F0ABB6]">
            <p>{errorMsg}</p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setReloadTick((t) => t + 1)}
            >
              Muat Ulang Informasi
            </Button>
          </div>
        ) : notifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-border bg-background/60 px-4 py-6 text-center">
            <BellRing className="h-7 w-7 text-[#C6A66B]" />
            <p className="mt-2 text-sm font-bold text-foreground">
              Belum ada notifikasi terbaru
            </p>
          </div>
        ) : (
          <div className="max-h-[36vh] space-y-2 overflow-y-auto pr-1">
            {notifications.map((item) => {
              const Icon = getWaliNotifIcon(item);
              const styles = getWaliNotifStyles(item);
              const dateLabel = item.dateIso
                ? formatTanggalIndonesia(item.dateIso)
                : '';
              const timeLabel = formatWaktuIndonesia(
                item.createdAt || item.dateIso
              );
              const dateTimeText = [dateLabel, timeLabel]
                .filter(Boolean)
                .join(' · ');

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectNotification(item)}
                  className={`group flex w-full items-start gap-2.5 rounded-lg border p-2.5 text-left transition-colors ${styles.card}`}
                >
                  <div
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${styles.iconBox}`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${styles.badge}`}
                      >
                        {item.badgeLabel}
                      </span>
                      {dateTimeText && (
                        <span className="text-[10px] tabular-nums text-muted-foreground">
                          {dateTimeText}
                        </span>
                      )}
                    </div>

                    <p className="mt-1 text-xs font-bold leading-snug text-foreground sm:text-sm">
                      {item.title}
                    </p>

                    <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                      {item.description}
                    </p>

                    <div className="mt-1 flex items-center justify-between gap-2">
                      {item.amountLabel ? (
                        <span
                          className={`text-[11px] font-bold tabular-nums ${styles.amount}`}
                        >
                          {item.amountLabel}
                        </span>
                      ) : (
                        <span />
                      )}
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-primary group-hover:underline">
                        <span>
                          {item.route === 'wali-tunggakan'
                            ? 'Lihat Tagihan'
                            : item.route === 'wali-tabungan'
                              ? 'Buka Tabungan'
                              : 'Lihat Detail'}
                        </span>
                        <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={dismissWaliLoginNotif}
          >
            Tutup
          </Button>
          <Button type="button" size="sm" onClick={handleLihatSemua}>
            <span>Lihat Semua</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </ModalDrawer>
  );
}
