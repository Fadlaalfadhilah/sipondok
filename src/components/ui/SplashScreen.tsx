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
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#F8F5ED] px-6 text-[#252822] transition-opacity duration-400 ease-out dark:bg-[#0B261F] dark:text-[#F8F5ED] ${
        exiting ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <div
        aria-hidden="true"
        className="pondok-accent-line fixed inset-x-0 top-0 h-1"
      />

      {/* Latar cahaya lembut bernuansa Deep Emerald & Champagne Gold */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
      >
        <div className="splash-glow-ring h-72 w-72 sm:h-96 sm:w-96 rounded-full bg-radial from-[#C6A66B]/22 via-[#123D32]/10 to-transparent blur-3xl dark:from-[#C6A66B]/25 dark:via-[#194B3C]/20" />
      </div>

      <div className="relative z-10 flex flex-col items-center text-center">
        <div className="splash-logo-enter relative flex items-center justify-center">
          <div
            aria-hidden="true"
            className="absolute -inset-3 rounded-3xl border border-[#C6A66B]/45 bg-[#FFFDF8]/60 shadow-lg dark:border-[#C6A66B]/35 dark:bg-[#123D32]/70"
          />
          <SipondokLogo
            size="xl"
            className="relative shadow-md"
          />
        </div>

        <div className="splash-title-enter mt-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-[#762F3B] dark:text-[#C6A66B]">
            Platform Administrasi Pesantren
          </p>
          <h1 className="mt-1 text-3xl sm:text-4xl font-bold tracking-tight text-[#123D32] dark:text-[#F8F5ED]">
            SIPONDOK
          </h1>
          <div
            aria-hidden="true"
            className="luxury-gold-rule mx-auto mt-2.5 w-28"
          />
        </div>

        <p className="splash-subtitle-enter mt-3 text-xs sm:text-sm font-semibold text-[#252822] dark:text-[#F8F5ED]">
          Sistem Informasi Pondok Pesantren Ulumul Qur&apos;an Putra
        </p>
        <p className="splash-subtitle-enter mt-0.5 text-[11px] text-[#5A5C52] dark:text-[#C9C2B0]">
          Duren Mekar · Depok
        </p>

        <div className="splash-loader-enter mt-7 flex flex-col items-center gap-2.5">
          <div className="h-1 w-36 overflow-hidden rounded-full bg-[#E5DCCB] dark:bg-[#194B3C]">
            <div className="splash-bar-sweep h-full w-2/3 rounded-full bg-gradient-to-r from-[#123D32] via-[#C6A66B] to-[#762F3B]" />
          </div>
          <span className="text-[11px] text-[#5A5C52] dark:text-[#C9C2B0]">
            Menyiapkan ruang layanan pesantren...
          </span>
        </div>
      </div>
    </div>
  );
}
