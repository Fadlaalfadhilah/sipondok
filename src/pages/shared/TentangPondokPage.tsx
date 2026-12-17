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
          className="luxury-btn-outline inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold"
        >
          <ArrowLeft className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          <span>
            Kembali ke {role === 'admin' ? 'Dashboard Admin' : 'Beranda Wali'}
          </span>
        </button>

        <p className="text-xs italic text-muted-foreground">
          Profil Resmi · Pondok Pesantren Ulumul Qur&apos;an Putra
        </p>
      </div>

      {/* 1. Hero Informasi & Kegiatan Keagamaan Pondok */}
      <section
        aria-label="Hero informasi dan kegiatan pondok"
        className="overflow-hidden rounded-2xl border border-[#C6A66B]/40 bg-gradient-to-br from-[#123D32] via-[#194B3C] to-[#0B261F] text-white shadow-md"
      >
        <div aria-hidden="true" className="pondok-accent-line h-1 w-full" />
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-6">
            <div className="flex items-center gap-3.5">
              <SipondokLogo size="md" className="ring-[#C6A66B]/45 shadow-md" />
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C6A66B]">
                  Profil Resmi Lembaga
                </p>
                <p className="text-xs text-white/80">
                  Duren Mekar, Bojongsari · Kota Depok
                </p>
              </div>
            </div>

            <div className="mt-7 space-y-3">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white leading-snug">
                Pondok Pesantren Ulumul Qur&apos;an Putra
              </h2>
              <div className="luxury-gold-rule max-w-[180px]" />
              <p className="text-sm leading-relaxed text-white/85">
                Membina generasi santri berilmu, berakhlak karimah, dan tertib
                amanah bersama keluarga besar dewan guru serta dukungan penuh wali
                santri.
              </p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-2 text-xs text-[#C6A66B]">
                <span>Pendidikan KMI &amp; Tahfidzul Qur&apos;an</span>
                <span aria-hidden="true">·</span>
                <span>Administrasi Transparan SIPONDOK</span>
              </div>
            </div>
          </div>

          <div className="relative min-h-[240px] sm:min-h-[300px] lg:col-span-6 bg-[#0B261F]">
            <PondokPhoto
              src={PONDOK_MEDIA.kegiatanPanggung.src}
              alt={PONDOK_MEDIA.kegiatanPanggung.alt}
              priority
              className="h-full w-full"
              imgClassName="h-full w-full object-cover object-[76%_20%]"
            />
          </div>
        </div>
      </section>

      {/* 2. Sambutan & Profil Pimpinan Pondok */}
      <section
        aria-label="Sambutan pimpinan pondok"
        className="luxury-card overflow-hidden rounded-2xl"
      >
        <div aria-hidden="true" className="pondok-accent-line h-1 w-full" />
        <div className="grid grid-cols-1 gap-6 p-5 sm:p-7 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-4">
            <div className="relative mx-auto max-w-[260px] lg:max-w-none aspect-[3/4] overflow-hidden rounded-xl border border-[#C6A66B]/40 bg-[#0B261F] shadow-xs">
              <PondokPhoto
                src={PONDOK_MEDIA.pimpinanPortrait.src}
                alt={PONDOK_MEDIA.pimpinanPortrait.alt}
                className="h-full w-full"
                imgClassName="h-full w-full object-cover object-[center_14%]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#0B261F]/95 via-[#0B261F]/55 to-transparent"
              />
              <div className="absolute inset-x-0 bottom-0 p-3.5 text-white">
                <p className="text-xs font-bold leading-snug">
                  Pimpinan Pondok Pesantren
                </p>
                <p className="text-[11px] text-[#C6A66B]">
                  Ulumul Qur&apos;an Putra · Depok
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-8 space-y-4">
            <div className="space-y-1.5">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#8C6D32] dark:text-[#C6A66B]">
                Sambutan Pimpinan Pondok
              </p>
              <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
                Sinergi Amanah antara Pondok dan Wali Santri
              </h3>
            </div>

            <blockquote className="rounded-xl border border-[#C6A66B]/35 bg-[#F2ECE0] dark:bg-[#16473A] p-4 sm:p-5 text-sm italic leading-relaxed text-foreground">
              &ldquo;Keberkahan pendidikan santri tumbuh dari ketekunan belajar di
              pondok serta doa dan dukungan tertib dari orang tua di rumah.
              Melalui SIPONDOK, seluruh informasi kewajiban administrasi dan
              tabungan uang saku putra Bapak/Ibu kami sajikan secara terbuka,
              rapi, dan mudah dipantau kapan saja.&rdquo;
            </blockquote>

            <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-3 text-xs">
              <div className="luxury-surface-soft rounded-xl p-3.5">
                <p className="flex items-center gap-1.5 font-bold text-primary">
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  <span>Jam Kantor TU</span>
                </p>
                <p className="mt-1 text-muted-foreground">
                  Sabtu – Kamis · 08.00 – 15.30 WIB
                </p>
              </div>
              <div className="luxury-surface-soft rounded-xl p-3.5">
                <p className="flex items-center gap-1.5 font-bold text-primary">
                  <Landmark className="h-3.5 w-3.5 shrink-0" />
                  <span>Kanal Pembayaran</span>
                </p>
                <p className="mt-1 text-muted-foreground">
                  Tunai Satu Pintu &amp; VA Bank Syariah Indonesia
                </p>
              </div>
              <div className="luxury-surface-soft rounded-xl p-3.5">
                <p className="flex items-center gap-1.5 font-bold text-[#8C6D32] dark:text-[#C6A66B]">
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  <span>Jadwal Sambang</span>
                </p>
                <p className="mt-1 text-muted-foreground">
                  Ahad · 09.00 – 16.00 WIB
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Potret Dewan Guru */}
      <section
        aria-label="Potret dewan guru"
        className="luxury-card overflow-hidden rounded-2xl p-5 sm:p-7"
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-6">
            <div className="mx-auto aspect-square w-full max-w-md overflow-hidden rounded-xl border border-[#C6A66B]/35 bg-[#F2ECE0] dark:bg-[#16473A] p-2">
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
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">
                Tenaga Pendidik &amp; Pembina Asrama
              </p>
              <h3 className="text-xl font-bold tracking-tight text-foreground">
                Potret Dewan Guru Pondok Pesantren Ulumul Qur&apos;an
              </h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Didampingi oleh para ustadz dan mu&apos;allimin yang mengampu
                kurikulum Kulliyatul Mu&apos;allimin Al-Islamiyah (KMI),
                tahfidzul Qur&apos;an, pembinaan bahasa Arab &amp; Inggris,
                serta pengasuhan disiplin harian santri di asrama.
              </p>
            </div>

            <div className="space-y-3 border-t border-border/60 pt-4 text-xs">
              <div className="flex items-start gap-2.5">
                <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <div>
                  <p className="font-bold text-foreground">
                    Kurikulum Terpadu KMI &amp; Tahfidz
                  </p>
                  <p className="text-muted-foreground">
                    Pengajaran ilmu syar&apos;i, umum, dan setoran hafalan
                    Al-Qur&apos;an terstruktur setiap hari.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Users className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <div>
                  <p className="font-bold text-foreground">
                    Pendampingan 24 Jam di Asrama
                  </p>
                  <p className="text-muted-foreground">
                    Pembina asrama memantau ibadah berjamaah, kesehatan, serta
                    kemandirian santri putra.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#8C6D32] dark:text-[#C6A66B]" />
                <div>
                  <p className="font-bold text-foreground">
                    Komunikasi Tertib dengan Wali Santri
                  </p>
                  <p className="text-muted-foreground">
                    Staf administrasi dan wali kelas terhubung melalui kanal
                    resmi pesantren dan SIPONDOK.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Lingkungan & Fasilitas Pondok Siang & Malam */}
      <section
        aria-label="Lingkungan dan fasilitas pondok siang dan malam"
        className="luxury-card overflow-hidden rounded-2xl p-5 sm:p-7"
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7 space-y-4 order-2 lg:order-1">
            <div className="space-y-1.5">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">
                Lingkungan &amp; Fasilitas Asrama
              </p>
              <h3 className="text-xl font-bold tracking-tight text-foreground">
                Suasana Kompleks Pondok Siang dan Malam
              </h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Kompleks asrama putra berlantai tiga dan lapangan utama dirancang
                untuk menunjang aktivitas belajar di siang hari maupun suasana
                tenang beribadah serta istirahat di malam hari.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
              <div className="luxury-surface-soft rounded-xl p-4">
                <p className="flex items-center gap-1.5 font-bold text-foreground">
                  <Building2 className="h-3.5 w-3.5 text-[#C6A66B]" />
                  <span>Aktivitas Siang Hari</span>
                </p>
                <p className="mt-1.5 leading-relaxed text-muted-foreground">
                  Kegiatan KBM kelas KMI, halaqah Al-Qur&apos;an, ekstrakurikuler,
                  serta olahraga santri di lapangan utama.
                </p>
              </div>
              <div className="rounded-xl border border-[#C6A66B]/35 bg-gradient-to-br from-[#123D32] to-[#0B261F] p-4 text-white">
                <p className="font-bold text-white">
                  Ketenangan Malam Hari
                </p>
                <p className="mt-1.5 leading-relaxed text-white/85">
                  Belajar malam terbimbing (muwajjah), pengawasan asrama, serta
                  penerangan penuh di seluruh koridor gedung.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 order-1 lg:order-2">
            <div className="relative mx-auto aspect-[9/16] max-h-[520px] w-full max-w-[300px] overflow-hidden rounded-xl border border-[#C6A66B]/40 bg-[#0B261F] shadow-xs">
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

      {/* 5. Kebersamaan & Kegiatan Besar Pondok */}
      <section
        aria-label="Kebersamaan santri dan kegiatan panggung pondok"
        className="overflow-hidden rounded-2xl border border-[#C6A66B]/40 bg-gradient-to-br from-[#123D32] via-[#194B3C] to-[#0B261F] text-white shadow-md"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="relative aspect-[16/10] lg:aspect-auto lg:min-h-[280px] lg:col-span-7 bg-[#0B261F]">
            <PondokPhoto
              src={PONDOK_MEDIA.adminHero.src}
              alt={PONDOK_MEDIA.adminHero.alt}
              className="h-full w-full"
              imgClassName="h-full w-full object-cover object-center"
            />
          </div>
          <div className="flex flex-col justify-center p-6 sm:p-8 lg:col-span-5 space-y-3">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#C6A66B]">
              Kebersamaan Santri &amp; Asatidz
            </p>
            <h3 className="text-xl sm:text-2xl font-bold leading-snug text-white">
              Panggung Gembira &amp; Pembinaan Kreativitas Santri
            </h3>
            <div className="luxury-gold-rule max-w-[140px]" />
            <p className="text-xs sm:text-sm leading-relaxed text-white/85">
              Menumbuhkan ukhuwah, kepercayaan diri, serta jiwa kepemimpinan
              santri melalui kegiatan seni, dakwah, dan organisasi pesantren.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
