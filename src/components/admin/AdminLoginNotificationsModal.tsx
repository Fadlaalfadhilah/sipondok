import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  CheckCircle2,
  Clock,
  Info,
  Megaphone,
  PhoneOff,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useSipondokData } from '../../context/SipondokDataContext';
import { supabase } from '../../lib/supabase';
import { supabaseServerApi } from '../../services/supabaseApi';
import type {
  JenisTagihan,
  MetodePembayaran,
  PembayaranRow,
  PengumumanPondok,
  StatusAktifSantri,
  StatusLunas,
  StatusPengiriman,
  StatusVerifikasi,
  TunggakanRow,
  WaliLinkRequest,
} from '../../types/sipondok';
import {
  buildAdminPriorityNotifications,
  formatTanggalIndonesia,
  formatWaktuIndonesia,
  type AdminPriorityNotification,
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

function getNotificationIcon(item: AdminPriorityNotification) {
  switch (item.category) {
    case 'Lewat Batas Bayar':
      return AlertTriangle;
    case 'Pengajuan Wali':
      return UserCheck;
    case 'Kontak WA Tidak Valid':
      return PhoneOff;
    case 'Pembayaran Ditolak':
      return XCircle;
    case 'Tagihan Aktif':
      return Clock;
    case 'Pengumuman Pondok':
      return Megaphone;
    case 'Pembayaran Terverifikasi':
      return CheckCircle2;
    default:
      return Info;
  }
}

function getPriorityStyles(priority: AdminPriorityNotification['priority']) {
  if (priority === 1) {
    return {
      card: 'border-[#762F3B]/45 bg-[#762F3B]/[0.05] hover:border-[#762F3B]/75 hover:bg-[#762F3B]/[0.09] dark:bg-[#762F3B]/15 dark:hover:bg-[#762F3B]/25',
      badge: 'border border-[#762F3B]/40 bg-[#762F3B] text-[#FFFDF8]',
      iconBox:
        'border border-[#762F3B]/35 bg-[#762F3B]/12 text-[#762F3B] dark:text-[#F0ABB6]',
      amount: 'text-[#762F3B] dark:text-[#F0ABB6]',
    };
  }
  if (priority === 2) {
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

export function AdminLoginNotificationsModal() {
  const {
    user,
    accessToken,
    showAdminLoginNotif,
    dismissAdminLoginNotif,
    setActiveRoute,
  } = useSipondokData();

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [reloadTick, setReloadTick] = useState(0);
  const [pengumuman, setPengumuman] = useState<PengumumanPondok[]>([]);
  const [tunggakan, setTunggakan] = useState<TunggakanRow[]>([]);
  const [pembayaran, setPembayaran] = useState<PembayaranRow[]>([]);
  const [waliRequests, setWaliRequests] = useState<WaliLinkRequest[]>([]);

  const open = Boolean(showAdminLoginNotif && user?.role === 'admin');

  useEffect(() => {
    if (!open || !user || user.role !== 'admin') return;

    const client = supabase;
    if (!client) {
      setErrorMsg('Konfigurasi Supabase belum tersedia.');
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setErrorMsg('');

    async function fetchAdminNotifications() {
      if (!client || !user || user.role !== 'admin') return;

      const [annRes, tagRes, payRes, waliRes] = await Promise.all([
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
            .from('data_tunggakan')
            .select(
              'id, santri_id, jenis_tagihan, keterangan, nominal_tagihan, sisa_nominal, batas_pembayaran, status_lunas, status_pengiriman, terakhir_dikirim, created_at, updated_at, santri:santri(nomor_induk, nama_santri, kelas, nama_wali, no_wa_wali, status_aktif)'
            )
            .neq('status_lunas', 'lunas')
            .order('updated_at', { ascending: false })
            .order('id', { ascending: false })
            .limit(25)
        ),
        withTimeout(
          client
            .from('data_pembayaran')
            .select(
              'id, nomor_kuitansi, santri_id, tunggakan_id, jenis_pembayaran, metode_pembayaran, nominal, tanggal_bayar, status_verifikasi, alasan_penolakan, dicatat_oleh, created_at, santri:santri(nomor_induk, nama_santri, kelas)'
            )
            .order('created_at', { ascending: false })
            .order('id', { ascending: false })
            .limit(15)
        ),
        accessToken
          ? withTimeout(supabaseServerApi.getAdminWaliRequests(accessToken)).catch(
              () => ({ requests: [] as WaliLinkRequest[] })
            )
          : Promise.resolve({ requests: [] as WaliLinkRequest[] }),
      ]);

      if (!active) return;

      if (annRes.error && tagRes.error && payRes.error) {
        throw new Error(
          annRes.error.message ||
            tagRes.error.message ||
            payRes.error.message ||
            'Gagal mengambil data notifikasi dari Supabase.'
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

      const mappedTag: TunggakanRow[] = (tagRes.data ?? []).map((row) => {
        const s = row.santri as unknown as {
          nomor_induk?: string;
          nama_santri?: string;
          kelas?: string;
          nama_wali?: string;
          no_wa_wali?: string;
          status_aktif?: StatusAktifSantri;
        } | null;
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
          nomor_induk: s?.nomor_induk ?? '',
          nama_santri: s?.nama_santri ?? `Santri #${row.santri_id}`,
          kelas: s?.kelas ?? '',
          nama_wali: s?.nama_wali ?? '',
          no_wa_wali: s?.no_wa_wali ?? '',
          status_aktif: s?.status_aktif ?? 'aktif',
          created_at:
            typeof row.created_at === 'string' ? row.created_at : undefined,
          updated_at:
            typeof row.updated_at === 'string' ? row.updated_at : undefined,
        };
      });

      const mappedPay: PembayaranRow[] = (payRes.data ?? []).map((row) => {
        const s = row.santri as unknown as {
          nomor_induk?: string;
          nama_santri?: string;
          kelas?: string;
        } | null;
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
          nomor_induk: s?.nomor_induk ?? '',
          nama_santri: s?.nama_santri ?? `Santri #${row.santri_id}`,
          kelas: s?.kelas ?? '',
          created_at: String(row.created_at ?? ''),
        };
      });

      setPengumuman(mappedAnn);
      setTunggakan(mappedTag);
      setPembayaran(mappedPay);
      setWaliRequests(waliRes.requests ?? []);
    }

    void fetchAdminNotifications()
      .catch((err) => {
        if (!active) return;
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Gagal memuat daftar notifikasi terbaru.'
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open, user?.id, user?.role, accessToken, reloadTick]);

  const notifications = useMemo(
    () =>
      buildAdminPriorityNotifications({
        tunggakan,
        pembayaran,
        pengumuman,
        waliRequests,
      }),
    [tunggakan, pembayaran, pengumuman, waliRequests]
  );

  const counts = useMemo(() => {
    let utama = 0;
    let tindakan = 0;
    let info = 0;
    for (const item of notifications) {
      if (item.priority === 1) utama += 1;
      else if (item.priority === 2) tindakan += 1;
      else info += 1;
    }
    return { utama, tindakan, info };
  }, [notifications]);

  function handleSelectNotification(item: AdminPriorityNotification) {
    dismissAdminLoginNotif();
    setActiveRoute(item.route);
  }

  function handleLihatSemua() {
    dismissAdminLoginNotif();
    setActiveRoute('pengumuman');
  }

  return (
    <ModalDrawer
      open={open}
      onClose={dismissAdminLoginNotif}
      variant="modal"
      size="md"
      title="Notifikasi Terbaru"
      subtitle="Pembaruan langsung dari Supabase berdasarkan tanggal terbaru."
    >
      <div className="space-y-3">
        {/* Ringkasan Prioritas — tidak pernah menampilkan tanda strip */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-lg border border-[#762F3B]/35 bg-[#762F3B]/[0.07] px-2 py-1.5 text-center">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#762F3B] dark:text-[#F0ABB6]">
              Prioritas Utama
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
                counts.utama
              )}
            </div>
          </div>
          <div className="rounded-lg border border-[#C6A66B]/45 bg-[#C6A66B]/[0.1] px-2 py-1.5 text-center">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#8B6A2E] dark:text-[#E2C893]">
              Perlu Tindakan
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
                counts.tindakan
              )}
            </div>
          </div>
          <div className="rounded-lg border border-[#194B3C]/30 bg-[#194B3C]/[0.07] px-2 py-1.5 text-center dark:border-[#C6A66B]/30 dark:bg-[#194B3C]/25">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#123D32] dark:text-[#C6A66B]">
              Informasi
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
                counts.info
              )}
            </div>
          </div>
        </div>

        {/* Daftar Notifikasi Terbaru */}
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
              Muat Ulang Notifikasi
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
              const Icon = getNotificationIcon(item);
              const styles = getPriorityStyles(item.priority);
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
                      <div className="flex flex-wrap items-center gap-1">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${styles.badge}`}
                        >
                          {item.category}
                        </span>
                        <span className="text-[10px] font-semibold text-muted-foreground">
                          {item.priorityLabel}
                        </span>
                      </div>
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
                        <span>Buka Halaman</span>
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
            onClick={dismissAdminLoginNotif}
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
