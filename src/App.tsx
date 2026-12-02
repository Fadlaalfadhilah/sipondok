/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { MobileBottomNav } from './components/layout/MobileBottomNav';
import { Sidebar } from './components/layout/Sidebar';
import { Topbar } from './components/layout/Topbar';
import { SantriDetailDrawer } from './components/ui/SantriDetailDrawer';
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
  const { user, authReady, activeRoute, setActiveRoute, logout } =
    useSipondokData();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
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
    <div className="min-h-screen bg-[#fafbf9] flex items-center justify-center text-sm text-slate-500 dark:bg-[#09110e] dark:text-slate-400">
      Memuat sesi SIPONDOK...
    </div>
  ) : !user ? (
    <LoginPage />
  ) : (
    <div className="min-h-screen bg-[#fafbf9] text-slate-900 dark:bg-[#09110e] dark:text-slate-100">
      <Sidebar
        user={user}
        activeRoute={activeRoute}
        onSelectRoute={setActiveRoute}
        onLogout={() => {
          setMobileOpen(false);
          void logout();
        }}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div
        className={`flex min-h-screen min-w-0 flex-col transition-[padding] duration-200 ${
          sidebarCollapsed ? 'lg:pl-20' : 'lg:pl-64'
        }`}
      >
        <Topbar
          user={user}
          activeRoute={activeRoute}
          onOpenMobile={() => setMobileOpen(true)}
          onQuickPay={() => setActiveRoute('pembayaran')}
        />

        <main className="flex-1 min-w-0 px-3.5 py-5 pb-24 sm:px-6 sm:py-6 lg:px-8 lg:pb-10">
          <div className="mx-auto w-full max-w-7xl min-w-0">
            <AnimatePresence mode="wait">
              <motion.div
                key={`${user.role}-${activeRoute}`}
                className="min-w-0 w-full"
                initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={shouldReduceMotion ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: shouldReduceMotion ? 0 : 0.16 }}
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
      </div>

      <MobileBottomNav
        role={user.role}
        activeRoute={activeRoute}
        onSelectRoute={setActiveRoute}
        onOpenDrawer={() => setMobileOpen(true)}
      />

      {user.role === 'admin' && <SantriDetailDrawer />}
    </div>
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
