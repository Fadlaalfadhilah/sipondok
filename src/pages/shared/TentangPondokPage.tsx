import {
  ArrowLeft,
  BookOpen,
  Building2,
  Clock,
  Landmark,
  MapPin,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { PondokPhoto } from '../../components/ui/PondokPhoto';
import { SipondokLogo } from '../../components/ui/SipondokLogo';
import { PONDOK_MEDIA } from '../../constants/pondokMedia';
import type { AppRoute, DbUserRole } from '../../types/sipondok';

interface TentangPondokPageProps {
  role: DbUserRole;
  onNavigate: (route: AppRoute) => void;
}

export function TentangPondokPage({
  role,
  onNavigate,
}: TentangPondokPageProps) {
  const backRoute: AppRoute =
    role === 'admin' ? 'dashboard' : 'wali-dashboard';

  return (
    <div className="mx-auto max-w-5xl min-w-0 space-y-6">
      {/* Top Bar Aksi Kembali */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onNavigate(backRoute)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            Kembali ke {role === 'admin' ? 'Dashboard Admin' : 'Beranda Wali'}
          </span>
        </button>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          Profil Resmi · Pondok Pesantren Ulumul Qur&apos;an Putra
        </p>
      </div>

      {/* 1. Hero Informasi & Kegiatan Keagamaan Pondok (BG 5) */}
      <section
        aria-label="Hero informasi dan kegiatan pondok"
        className="relative min-h-[260px] sm:min-h-[320px] overflow-hidden rounded-2xl border border-emerald-900/40 bg-emerald-950 text-white shadow-sm"
      >
        {/* Background Photo Layer */}
        <PondokPhoto
          src={PONDOK_MEDIA.kegiatanPanggung.src}
          alt={PONDOK_MEDIA.kegiatanPanggung.alt}
          decorative
          priority
          className="pointer-events-none absolute inset-0 h-full w-full"
          imgClassName="h-full w-full object-cover object-[76%_22%] sm:object-[80%_20%]"
        />

        {/* Scrim Hijau Gelap Bernuansa Identitas Pondok (teks putih tetap tajam, penceramah di kanan tetap terlihat) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-emerald-950/95 via-emerald-950/80 to-emerald-950/25"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-emerald-950/85 via-transparent to-emerald-950/30 sm:from-emerald-950/45"
        />

        <div
          aria-hidden="true"
          className="pondok-accent-line relative z-10 h-1 w-full"
        />

        {/* Foreground Layer */}
        <div className="relative z-10 flex min-h-[256px] sm:min-h-[316px] flex-col justify-between p-5 sm:p-8">
          <div className="flex items-center gap-3">
            <SipondokLogo size="md" className="ring-white/25 shadow-md" />
            <div>
              <p className="text-xs font-semibold tracking-wide text-emerald-200">
                Profil Resmi Lembaga
              </p>
              <p className="text-[11px] text-emerald-100/80">
                Duren Mekar, Bojongsari · Kota Depok
              </p>
            </div>
          </div>

          <div className="mt-6 max-w-xl space-y-2.5">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white leading-snug">
              Pondok Pesantren Ulumul Qur&apos;an Putra
            </h2>
            <p className="text-sm leading-relaxed text-emerald-50/95">
              Membina generasi santri berilmu, berakhlak karimah, dan tertib
              amanah bersama keluarga besar dewan guru serta dukungan penuh wali
              santri.
            </p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs text-emerald-100/90">
              <span>Pendidikan KMI &amp; Tahfidzul Qur&apos;an</span>
              <span aria-hidden="true">·</span>
              <span>Administrasi Transparan SIPONDOK</span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Sambutan & Profil Pimpinan Pondok (BG 4) */}
      <section
        aria-label="Sambutan pimpinan pondok"
        className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
      >
        <div aria-hidden="true" className="pondok-accent-line h-1 w-full" />
        <div className="grid grid-cols-1 gap-6 p-5 sm:p-6 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-4">
            <div className="relative mx-auto max-w-[260px] lg:max-w-none aspect-[3/4] overflow-hidden rounded-xl border border-slate-200 bg-slate-900 shadow-xs dark:border-slate-700">
              <PondokPhoto
                src={PONDOK_MEDIA.pimpinanPortrait.src}
                alt={PONDOK_MEDIA.pimpinanPortrait.alt}
                className="h-full w-full"
                imgClassName="h-full w-full object-cover object-[center_14%]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-emerald-950/92 via-emerald-950/60 to-transparent"
              />
              <div className="absolute inset-x-0 bottom-0 p-3.5 text-white">
                <p className="text-xs font-bold leading-snug">
                  Pimpinan Pondok Pesantren
                </p>
                <p className="text-[11px] text-emerald-100/90">
                  Ulumul Qur&apos;an Putra · Depok
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-8 space-y-4">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[#b91c1c] dark:text-red-400">
                Sambutan Pimpinan Pondok
              </p>
              <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Sinergi Amanah antara Pondok dan Wali Santri
              </h3>
            </div>

            <blockquote className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-4 text-sm leading-relaxed text-slate-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-slate-200">
              &ldquo;Keberkahan pendidikan santri tumbuh dari ketekunan belajar di
              pondok serta doa dan dukungan tertib dari orang tua di rumah.
              Melalui SIPONDOK, seluruh informasi kewajiban administrasi dan
              tabungan uang saku putra Bapak/Ibu kami sajikan secara terbuka,
              rapi, dan mudah dipantau kapan saja.&rdquo;
            </blockquote>

            <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-3 text-xs">
              <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <p className="flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-400">
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  <span>Jam Kantor TU</span>
                </p>
                <p className="mt-1 text-slate-600 dark:text-slate-300">
                  Sabtu – Kamis · 08.00 – 15.30 WIB
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <p className="flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-400">
                  <Landmark className="h-3.5 w-3.5 shrink-0" />
                  <span>Kanal Pembayaran</span>
                </p>
                <p className="mt-1 text-slate-600 dark:text-slate-300">
                  Tunai Satu Pintu &amp; VA Bank Syariah Indonesia
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <p className="flex items-center gap-1.5 font-semibold text-[#b91c1c] dark:text-red-400">
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  <span>Jadwal Sambang</span>
                </p>
                <p className="mt-1 text-slate-600 dark:text-slate-300">
                  Ahad · 09.00 – 16.00 WIB
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Potret Dewan Guru (BG 2 — Poster utuh object-contain tanpa memotong logo/teks) */}
      <section
        aria-label="Potret dewan guru"
        className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-6">
            <div className="mx-auto aspect-square w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-[#e8f5f3] p-2 dark:border-slate-700 dark:bg-slate-950">
              <PondokPhoto
                src={PONDOK_MEDIA.dewanGuruPoster.src}
                alt={PONDOK_MEDIA.dewanGuruPoster.alt}
                className="h-full w-full rounded-lg"
                imgClassName="h-full w-full object-contain"
              />
            </div>
          </div>

          <div className="lg:col-span-6 space-y-4">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                Tenaga Pendidik &amp; Pembina Asrama
              </p>
              <h3 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                Potret Dewan Guru Pondok Pesantren Ulumul Qur&apos;an
              </h3>
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Didampingi oleh para ustadz dan mu&apos;allimin yang mengampu
                kurikulum Kulliyatul Mu&apos;allimin Al-Islamiyah (KMI),
                tahfidzul Qur&apos;an, pembinaan bahasa Arab &amp; Inggris,
                serta pengasuhan disiplin harian santri di asrama.
              </p>
            </div>

            <div className="space-y-2.5 border-t border-slate-200 pt-4 text-xs dark:border-slate-800">
              <div className="flex items-start gap-2.5">
                <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                <div>
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    Kurikulum Terpadu KMI &amp; Tahfidz
                  </p>
                  <p className="text-slate-600 dark:text-slate-400">
                    Pengajaran ilmu syar&apos;i, umum, dan setoran hafalan
                    Al-Qur&apos;an terstruktur setiap hari.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Users className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                <div>
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    Pendampingan 24 Jam di Asrama
                  </p>
                  <p className="text-slate-600 dark:text-slate-400">
                    Pembina asrama memantau ibadah berjamaah, kesehatan, serta
                    kemandirian santri putra.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#c81e1e] dark:text-red-400" />
                <div>
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    Komunikasi Tertib dengan Wali Santri
                  </p>
                  <p className="text-slate-600 dark:text-slate-400">
                    Staf administrasi dan wali kelas terhubung melalui kanal
                    resmi pesantren dan SIPONDOK.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Lingkungan & Fasilitas Pondok Siang & Malam (BG 3) */}
      <section
        aria-label="Lingkungan dan fasilitas pondok siang dan malam"
        className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7 space-y-4 order-2 lg:order-1">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                Lingkungan &amp; Fasilitas Asrama
              </p>
              <h3 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                Suasana Kompleks Pondok Siang dan Malam
              </h3>
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Kompleks asrama putra berlantai tiga dan lapangan utama dirancang
                untuk menunjang aktivitas belajar di siang hari maupun suasana
                tenang beribadah serta istirahat di malam hari.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
                <p className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                  <Building2 className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                  <span>Aktivitas Siang Hari</span>
                </p>
                <p className="mt-1 leading-relaxed text-slate-600 dark:text-slate-300">
                  Kegiatan KBM kelas KMI, halaqah Al-Qur&apos;an, ekstrakurikuler,
                  serta olahraga santri di lapangan utama.
                </p>
              </div>
              <div className="rounded-xl border border-emerald-900/20 bg-emerald-950 p-3.5 text-emerald-50">
                <p className="font-semibold text-white">
                  Ketenangan Malam Hari
                </p>
                <p className="mt-1 leading-relaxed text-emerald-100/90">
                  Belajar malam terbimbing (muwajjah), pengawasan asrama, serta
                  penerangan penuh di seluruh koridor gedung.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 order-1 lg:order-2">
            <div className="relative mx-auto aspect-[9/16] max-h-[520px] w-full max-w-[300px] overflow-hidden rounded-xl border border-slate-200 bg-slate-950 shadow-xs dark:border-slate-700">
              <PondokPhoto
                src={PONDOK_MEDIA.lingkunganPondok.src}
                alt={PONDOK_MEDIA.lingkunganPondok.alt}
                className="h-full w-full"
                imgClassName="h-full w-full object-contain"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 5. Kebersamaan & Kegiatan Besar Pondok (BG 1) */}
      <section
        aria-label="Kebersamaan santri dan kegiatan panggung pondok"
        className="relative min-h-[240px] sm:min-h-[280px] overflow-hidden rounded-2xl border border-emerald-900/40 bg-emerald-950 text-white shadow-xs"
      >
        <PondokPhoto
          src={PONDOK_MEDIA.adminHero.src}
          alt={PONDOK_MEDIA.adminHero.alt}
          decorative
          className="pointer-events-none absolute inset-0 h-full w-full"
          imgClassName="h-full w-full object-cover object-[center_42%]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-emerald-950/95 via-emerald-950/60 to-emerald-950/20"
        />
        <div className="relative z-10 flex min-h-[240px] sm:min-h-[280px] flex-col justify-end p-5 sm:p-7">
          <p className="text-xs font-semibold text-emerald-200">
            Kebersamaan Santri &amp; Asatidz
          </p>
          <h3 className="mt-1 text-lg sm:text-xl font-bold text-white">
            Panggung Gembira &amp; Pembinaan Kreativitas Santri
          </h3>
          <p className="mt-1 max-w-2xl text-xs sm:text-sm leading-relaxed text-emerald-50/90">
            Menumbuhkan ukhuwah, kepercayaan diri, serta jiwa kepemimpinan
            santri melalui kegiatan seni, dakwah, dan organisasi pesantren.
          </p>
        </div>
      </section>
    </div>
  );
}
