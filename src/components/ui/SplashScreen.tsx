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
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#0B261F] px-6 text-[#FFFDF8] transition-opacity duration-400 ease-out ${
        exiting ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <div
        aria-hidden="true"
        className="pondok-accent-line fixed inset-x-0 top-0 h-1"
      />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
      >
        <div className="splash-glow-ring h-72 w-72 rounded-full bg-radial from-[#194B3C]/60 via-[#123D32]/25 to-transparent sm:h-96 sm:w-96" />
      </div>

      <div className="relative z-10 flex flex-col items-center rounded-2xl border border-[#C6A66B]/30 bg-[#123D32] px-8 py-9 text-center shadow-2xl sm:px-12">
        <div className="splash-logo-enter relative flex items-center justify-center">
          <div
            aria-hidden="true"
            className="absolute -inset-2.5 rounded-3xl border border-[#C6A66B]/35 bg-[#0B261F]"
          />
          <SipondokLogo size="xl" className="relative shadow-md" />
        </div>

        <div className="splash-title-enter mt-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-[#C6A66B]">
            Platform Administrasi Pesantren
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#FFFDF8] sm:text-4xl">
            SIPONDOK
          </h1>
          <div
            aria-hidden="true"
            className="luxury-gold-rule mx-auto mt-2.5 w-28"
          />
        </div>

        <p className="splash-subtitle-enter mt-3 text-xs font-semibold text-[#FFFDF8] sm:text-sm">
          Sistem Informasi Pondok Pesantren Ulumul Qur&apos;an Putra
        </p>
        <p className="splash-subtitle-enter mt-0.5 text-[11px] text-[#E5DCCB]">
          Duren Mekar · Depok
        </p>

        <div className="splash-loader-enter mt-7 flex flex-col items-center gap-2.5">
          <div className="h-1.5 w-40 overflow-hidden rounded-full bg-[#0B261F]">
            <div className="splash-bar-sweep h-full w-2/3 rounded-full bg-gradient-to-r from-[#194B3C] via-[#C6A66B] to-[#FFFDF8]" />
          </div>
          <span className="text-[11px] text-[#C9C2B0]">
            Menyiapkan ruang layanan pesantren...
          </span>
        </div>
      </div>
    </div>
  );
}
