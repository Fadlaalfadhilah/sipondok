/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { MobileBottomNav } from './components/layout/MobileBottomNav';
import { Sidebar } from './components/layout/Sidebar';
import { Topbar } from './components/layout/Topbar';
import { AdminLoginNotificationsModal } from './components/admin/AdminLoginNotificationsModal';
import { WaliLoginNotificationsModal } from './components/wali/WaliLoginNotificationsModal';
import { WaliPinSetupGate } from './components/wali/WaliPinSetupGate';
import { SantriDetailDrawer } from './components/ui/SantriDetailDrawer';
import { SidebarInset, SidebarProvider } from './components/ui/sidebar';
import { SplashScreen } from './components/ui/SplashScreen';
import { ToastProvider } from './components/ui/ToastProvider';
import { UserProfileView } from './components/profile/UserProfileView';
import {
  SipondokDataProvider,
  useSipondokData,
} from './context/SipondokDataContext';
import { LoginPage } from './pages/LoginPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { LaporanPage } from './pages/admin/LaporanPage';
import { ManajemenPenggunaPage } from './pages/admin/ManajemenPenggunaPage';
import { PanduanXamppPage } from './pages/admin/PanduanXamppPage';
import { PembayaranPage } from './pages/admin/PembayaranPage';
import { PengaturanDatabasePage } from './pages/admin/PengaturanDatabasePage';
import { PengumumanPage } from './pages/admin/PengumumanPage';
import { RencanaApsiPage } from './pages/admin/RencanaApsiPage';
import { RiwayatPage } from './pages/admin/RiwayatPage';
import { SantriPage } from './pages/admin/SantriPage';
import { TabunganPage } from './pages/admin/TabunganPage';
import { TunggakanPage } from './pages/admin/TunggakanPage';
import { WaliListPage } from './pages/admin/WaliListPage';
import { WaliDashboardPage } from './pages/wali/WaliDashboardPage';
import { WaliTabunganPage } from './pages/wali/WaliTabunganPage';
import { WaliTunggakanPage } from './pages/wali/WaliTunggakanPage';
import { TentangPondokPage } from './pages/shared/TentangPondokPage';

function SipondokShell() {
  const {
    user,
    authReady,
    waliHasPin,
    activeRoute,
    setActiveRoute,
    canGoBack,
    goBack,
    logout,
  } = useSipondokData();

  const shouldReduceMotion = useReducedMotion();

  // Splash screen hanya tampil satu kali saat website pertama kali dibuka / di-refresh
  const [minSplashElapsed, setMinSplashElapsed] = useState(false);
  const [splashExiting, setSplashExiting] = useState(false);
  const [splashDismissed, setSplashDismissed] = useState(false);

  useEffect(() => {
    const durationMs = shouldReduceMotion ? 350 : 1750;
    const timer = window.setTimeout(() => {
      setMinSplashElapsed(true);
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [shouldReduceMotion]);

  useEffect(() => {
    if (!authReady || !minSplashElapsed || splashDismissed) return;
    setSplashExiting(true);
    const fadeTimer = window.setTimeout(
      () => {
        setSplashDismissed(true);
      },
      shouldReduceMotion ? 120 : 400
    );
    return () => window.clearTimeout(fadeTimer);
  }, [authReady, minSplashElapsed, splashDismissed, shouldReduceMotion]);

  const showSplash = !splashDismissed;

  const mainContent = !authReady ? (
    <div className="min-h-screen bg-[#F8F5ED] flex items-center justify-center p-4 dark:bg-[#0B261F]">
      <div className="rounded-2xl border border-[#E5DCCB] bg-[#FFFDF8] px-6 py-4 text-sm font-semibold text-[#123D32] shadow-sm dark:border-[#C6A66B]/25 dark:bg-[#123D32] dark:text-[#FFFDF8]">
        Memuat sesi SIPONDOK...
      </div>
    </div>
  ) : !user ? (
    <LoginPage />
  ) : user.role === 'wali_santri' && waliHasPin !== true ? (
    <WaliPinSetupGate />
  ) : (
    <SidebarProvider defaultOpen={true}>
      <Sidebar
        user={user}
        activeRoute={activeRoute}
        onSelectRoute={setActiveRoute}
        onLogout={() => {
          void logout();
        }}
      />

      <SidebarInset>
        <Topbar
          user={user}
          activeRoute={activeRoute}
          onQuickPay={() => setActiveRoute('pembayaran')}
        />

        <main className="flex-1 min-w-0 px-3.5 py-4 pb-24 sm:px-6 sm:py-6 lg:px-8 lg:pb-12">
          <div className="mx-auto w-full max-w-7xl min-w-0">
            {canGoBack &&
              activeRoute !== 'wali-tunggakan' &&
              activeRoute !== 'wali-tabungan' && (
                <div className="mb-4 flex items-center">
                  <button
                    type="button"
                    onClick={goBack}
                    aria-label="Kembali ke halaman sebelumnya"
                    className="luxury-btn-emerald inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
                  >
                    <ArrowLeft className="h-4 w-4 shrink-0" />
                    <span>Kembali</span>
                  </button>
                </div>
              )}
            <AnimatePresence mode="wait">
              <motion.div
                key={`${user.role}-${activeRoute}`}
                className="min-w-0 w-full"
                initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={shouldReduceMotion ? undefined : { opacity: 0, y: -4 }}
                transition={{
                  duration: shouldReduceMotion ? 0 : 0.2,
                  ease: [0.22, 1, 0.36, 1],
                }}
              >
                {user.role === 'admin' && (
                  <>
                    {activeRoute === 'dashboard' && (
                      <AdminDashboardPage onNavigate={setActiveRoute} />
                    )}
                    {activeRoute === 'santri' && <SantriPage />}
                    {activeRoute === 'wali-list' && <WaliListPage />}
                    {activeRoute === 'tunggakan' && <TunggakanPage />}
                    {activeRoute === 'pembayaran' && <PembayaranPage />}
                    {activeRoute === 'tabungan' && <TabunganPage />}
                    {activeRoute === 'laporan' && <LaporanPage />}
                    {activeRoute === 'riwayat' && <RiwayatPage />}
                    {activeRoute === 'pengumuman' && <PengumumanPage />}
                    {activeRoute === 'tentang-pondok' && (
                      <TentangPondokPage
                        role="admin"
                        onNavigate={setActiveRoute}
                      />
                    )}
                    {activeRoute === 'pengguna' && <ManajemenPenggunaPage />}
                    {activeRoute === 'profil' && <UserProfileView />}
                    {activeRoute === 'pengaturan-supabase' && (
                      <PengaturanDatabasePage />
                    )}
                    {activeRoute === 'panduan-supabase' && (
                      <PanduanXamppPage />
                    )}
                    {activeRoute === 'rencana-apsi' && <RencanaApsiPage />}
                  </>
                )}

                {user.role === 'wali_santri' && (
                  <>
                    {activeRoute === 'wali-dashboard' && (
                      <WaliDashboardPage
                        user={user}
                        onNavigate={setActiveRoute}
                      />
                    )}
                    {activeRoute === 'wali-tunggakan' && (
                      <WaliTunggakanPage onBack={setActiveRoute} />
                    )}
                    {activeRoute === 'wali-tabungan' && (
                      <WaliTabunganPage onBack={setActiveRoute} />
                    )}
                    {activeRoute === 'wali-tentang-pondok' && (
                      <TentangPondokPage
                        role="wali_santri"
                        onNavigate={setActiveRoute}
                      />
                    )}
                    {activeRoute === 'wali-profil' && <UserProfileView />}
                  </>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </SidebarInset>

      <MobileBottomNav
        role={user.role}
        activeRoute={activeRoute}
        onSelectRoute={setActiveRoute}
      />

      {user.role === 'admin' && <SantriDetailDrawer />}
      {user.role === 'admin' && <AdminLoginNotificationsModal />}
      {user.role === 'wali_santri' && <WaliLoginNotificationsModal />}
    </SidebarProvider>
  );

  return (
    <>
      {mainContent}
      {showSplash && <SplashScreen exiting={splashExiting} />}
    </>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <SipondokDataProvider>
        <SipondokShell />
      </SipondokDataProvider>
    </ToastProvider>
  );
}
