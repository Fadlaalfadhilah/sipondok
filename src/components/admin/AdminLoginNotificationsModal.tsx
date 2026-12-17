import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  CheckCheck,
  CheckCircle2,
  Clock,
  Info,
  Megaphone,
  PhoneOff,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useSipondokData } from '../../context/SipondokDataContext';
import type { UnifiedNotificationItem } from '../../types/sipondok';
import {
  formatTanggalIndonesia,
  formatWaktuIndonesia,
} from '../../utils/sipondokLogic';
import { Button } from '../ui/button';
import { ModalDrawer } from '../ui/ModalDrawer';

function getNotificationIcon(item: UnifiedNotificationItem) {
  switch (item.category) {
    case 'Wali Baru Terdaftar':
    case 'Pengajuan Wali':
      return UserCheck;
    case 'Verifikasi Pembayaran':
    case 'Mendekati Jatuh Tempo':
    case 'Tagihan Aktif':
      return Clock;
    case 'Lewat Batas Bayar':
      return AlertTriangle;
    case 'Kontak WA Tidak Valid':
      return PhoneOff;
    case 'Pembayaran Ditolak':
      return XCircle;
    case 'Pengumuman Pondok':
      return Megaphone;
    case 'Pembayaran Terverifikasi':
      return CheckCircle2;
    default:
      return Info;
  }
}

function getPriorityStyles(priority: UnifiedNotificationItem['priority']) {
  if (priority === 1) {
    return {
      card: 'border-[#762F3B]/40 bg-[#762F3B]/8 hover:border-[#762F3B]/70 hover:bg-[#762F3B]/12 dark:bg-[#762F3B]/20 dark:hover:bg-[#762F3B]/30',
      badge: 'border border-[#762F3B]/40 bg-[#762F3B] text-[#FFFDF8]',
      iconBox:
        'border border-[#762F3B]/30 bg-[#762F3B]/10 text-[#762F3B] dark:text-[#E89AA6]',
      amount: 'text-[#762F3B] dark:text-[#E89AA6]',
    };
  }
  if (priority === 2) {
    return {
      card: 'border-[#C6A66B]/45 bg-[#C6A66B]/10 hover:border-[#C6A66B] hover:bg-[#C6A66B]/16 dark:bg-[#C6A66B]/12',
      badge:
        'border border-[#C6A66B]/55 bg-[#C6A66B]/20 text-foreground dark:text-[#C6A66B]',
      iconBox:
        'border border-[#C6A66B]/45 bg-[#C6A66B]/15 text-[#8C6D32] dark:text-[#C6A66B]',
      amount: 'text-[#8C6D32] dark:text-[#C6A66B]',
    };
  }
  return {
    card: 'border-[#E5DCCB] bg-[#FFFDF8] hover:border-[#C6A66B] hover:bg-[#F2ECE0]/70 dark:border-[#C6A66B]/20 dark:bg-[#123D32] dark:hover:bg-[#16473A]',
    badge:
      'border border-[#194B3C]/25 bg-[#194B3C]/10 text-[#123D32] dark:border-[#C6A66B]/30 dark:bg-[#194B3C]/50 dark:text-[#C6A66B]',
    iconBox:
      'border border-[#194B3C]/20 bg-[#194B3C]/10 text-[#123D32] dark:text-[#C6A66B]',
    amount: 'text-primary',
  };
}

export function AdminLoginNotificationsModal() {
  const {
    user,
    showAdminLoginNotif,
    dismissAdminLoginNotif,
    setActiveRoute,
    openSantriDetail,
    notifications,
    readNotificationIds,
    unreadNotificationCount,
    notificationsLoading,
    notificationsError,
    refreshNotifications,
    markNotificationsRead,
    markAllNotificationsRead,
  } = useSipondokData();

  const [tab, setTab] = useState<'all' | 'unread'>('all');
  const open = Boolean(showAdminLoginNotif && user?.role === 'admin');

  const readSet = useMemo(
    () => new Set(readNotificationIds),
    [readNotificationIds]
  );

  const adminNotifications = useMemo(
    () => notifications.filter((item) => item.role === 'admin'),
    [notifications]
  );

  const displayed = useMemo(
    () =>
      tab === 'unread'
        ? adminNotifications.filter((item) => !readSet.has(item.id))
        : adminNotifications,
    [tab, adminNotifications, readSet]
  );

  const counts = useMemo(() => {
    let utama = 0;
    let tindakan = 0;
    let info = 0;
    for (const item of adminNotifications) {
      if (item.priority === 1) utama += 1;
      else if (item.priority === 2) tindakan += 1;
      else info += 1;
    }
    return { utama, tindakan, info };
  }, [adminNotifications]);

  function handleSelectNotification(item: UnifiedNotificationItem) {
    void markNotificationsRead([item.id]);
    dismissAdminLoginNotif();
    if (item.category === 'Kontak WA Tidak Valid' && item.santriId) {
      setActiveRoute('santri');
      openSantriDetail(item.santriId);
      return;
    }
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
          <div className="rounded-xl border border-[#762F3B]/35 bg-[#762F3B]/10 px-2 py-2 text-center">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#762F3B] dark:text-[#E89AA6]">
              Prioritas Utama
            </p>
            <div className="mt-0.5 text-base font-bold tabular-nums text-foreground">
              {notificationsLoading ? (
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
          <div className="rounded-xl border border-[#C6A66B]/45 bg-[#C6A66B]/12 px-2 py-2 text-center">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#8C6D32] dark:text-[#C6A66B]">
              Perlu Tindakan
            </p>
            <div className="mt-0.5 text-base font-bold tabular-nums text-foreground">
              {notificationsLoading ? (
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
          <div className="rounded-xl border border-[#E5DCCB] bg-[#F2ECE0] px-2 py-2 text-center dark:border-[#C6A66B]/20 dark:bg-[#16473A]">
            <p className="text-[10px] font-bold uppercase tracking-wider text-primary">
              Informasi
            </p>
            <div className="mt-0.5 text-base font-bold tabular-nums text-foreground">
              {notificationsLoading ? (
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

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-xl border border-[#E5DCCB] bg-[#F2ECE0] p-0.5 dark:border-[#C6A66B]/20 dark:bg-[#0B261F]">
            <button
              type="button"
              onClick={() => setTab('all')}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-all ${
                tab === 'all'
                  ? 'bg-[#123D32] text-[#FFFDF8] shadow-sm dark:bg-[#194B3C] dark:text-[#C6A66B]'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Riwayat ({adminNotifications.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('unread')}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-all ${
                tab === 'unread'
                  ? 'bg-[#123D32] text-[#FFFDF8] shadow-sm dark:bg-[#194B3C] dark:text-[#C6A66B]'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Belum Dibaca ({unreadNotificationCount})
            </button>
          </div>
          {unreadNotificationCount > 0 && (
            <button
              type="button"
              onClick={() => void markAllNotificationsRead()}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              <span>Tandai semua dibaca</span>
            </button>
          )}
        </div>

        {/* Daftar Notifikasi Terbaru */}
        {notificationsLoading && adminNotifications.length === 0 ? (
          <div className="space-y-2 py-1">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="h-16 animate-pulse rounded-lg border border-border bg-secondary/40"
              />
            ))}
          </div>
        ) : notificationsError && adminNotifications.length === 0 ? (
          <div className="space-y-2.5 rounded-xl border border-[#762F3B]/40 bg-[#762F3B]/10 p-3.5 text-xs text-[#762F3B] dark:text-[#E89AA6]">
            <p>{notificationsError}</p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void refreshNotifications({ silent: false })}
            >
              Muat Ulang Notifikasi
            </Button>
          </div>
        ) : displayed.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-[#E5DCCB] bg-[#F2ECE0]/70 px-4 py-6 text-center dark:border-[#C6A66B]/20 dark:bg-[#16473A]">
            <BellRing className="h-7 w-7 text-[#C6A66B]" />
            <p className="mt-2 text-sm font-bold text-foreground">
              {tab === 'unread'
                ? 'Semua notifikasi sudah dibaca'
                : 'Belum ada notifikasi terbaru'}
            </p>
          </div>
        ) : (
          <div className="max-h-[36vh] space-y-2 overflow-y-auto pr-1">
            {displayed.map((item) => {
              const Icon = getNotificationIcon(item);
              const styles = getPriorityStyles(item.priority);
              const isRead = readSet.has(item.id);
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
                  className={`group flex w-full items-start gap-2.5 rounded-xl border p-2.5 text-left transition-all ${
                    styles.card
                  } ${isRead ? 'opacity-75' : ''}`}
                >
                  <div
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${styles.iconBox}`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <div className="flex flex-wrap items-center gap-1">
                        {!isRead && (
                          <span
                            aria-label="Belum dibaca"
                            className="h-2 w-2 rounded-full bg-[#762F3B] dark:bg-[#C6A66B]"
                          />
                        )}
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${styles.badge}`}
                        >
                          {item.category}
                        </span>
                        <span className="text-[10px] font-semibold text-muted-foreground">
                          {item.badgeLabel}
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
