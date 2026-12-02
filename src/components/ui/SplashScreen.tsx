import { SipondokLogo } from './SipondokLogo';

interface SplashScreenProps {
  exiting: boolean;
}

export function SplashScreen({ exiting }: SplashScreenProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Memuat SIPONDOK"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#fafbf9] px-6 text-slate-900 transition-opacity duration-400 ease-out dark:bg-[#09110e] dark:text-slate-100 ${
        exiting ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      {/* Garis aksen hijau-merah di tepi atas */}
      <div
        aria-hidden="true"
        className="pondok-accent-line fixed inset-x-0 top-0 h-1"
      />

      {/* Latar cahaya halus bernuansa hijau & merah logo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
      >
        <div className="splash-glow-ring h-64 w-64 sm:h-80 sm:w-80 rounded-full bg-gradient-to-tr from-emerald-600/15 via-emerald-500/10 to-red-600/15 blur-3xl dark:from-emerald-500/20 dark:via-emerald-700/10 dark:to-red-500/15" />
      </div>

      <div className="relative z-10 flex flex-col items-center text-center">
        {/* Logo resmi pondok dengan glow lembut */}
        <div className="splash-logo-enter relative flex items-center justify-center">
          <div
            aria-hidden="true"
            className="absolute -inset-2 rounded-3xl bg-gradient-to-br from-emerald-500/20 via-transparent to-red-500/20 blur-md dark:from-emerald-400/25 dark:to-red-500/20"
          />
          <SipondokLogo
            size="xl"
            className="relative shadow-lg ring-emerald-700/15 dark:ring-white/20"
          />
        </div>

        {/* Tulisan SIPONDOK & subjudul */}
        <div className="splash-title-enter mt-5">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            SIPONDOK
          </h1>
          <div
            aria-hidden="true"
            className="pondok-accent-line mx-auto mt-2 h-0.5 w-16 rounded-full"
          />
        </div>

        <p className="splash-subtitle-enter mt-2.5 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300">
          Sistem Informasi Pondok Pesantren
        </p>
        <p className="splash-subtitle-enter mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
          Pondok Pesantren Ulumul Qur&apos;an Putra
        </p>

        {/* Loading indicator minimalis */}
        <div className="splash-loader-enter mt-6 flex flex-col items-center gap-2">
          <div className="h-1 w-32 sm:w-36 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div className="pondok-accent-line splash-bar-sweep h-full w-2/3 rounded-full" />
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Menyiapkan portal pesantren...
          </span>
        </div>
      </div>
    </div>
  );
}
