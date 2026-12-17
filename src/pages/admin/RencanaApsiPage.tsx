import { Cpu, FileText, Layers } from 'lucide-react';

const PROBLEM_ROWS = [
  {
    id: 'T-01',
    masalah: 'Pencatatan pembayaran tunai dilakukan 2 kali (manual lalu disalin).',
    dampak: 'Data salah/tidak tercatat, klaim butuh bukti kuitansi, pekerjaan menumpuk.',
    req: 'FR-03, FR-04 (UC-03, UC-04)',
  },
  {
    id: 'T-02',
    masalah: 'Info tunggakan sulit disampaikan (cari nomor wali satu per satu).',
    dampak: 'Butuh 1–2 minggu, risiko salah nama/nominal, komplain saat perpulangan.',
    req: 'FR-05 s.d. FR-08 (UC-05, UC-06, UC-07)',
  },
  {
    id: 'T-03',
    masalah: 'Tabungan buku fisik (±800 santri oleh 2 staf) rawan salah saldo & hilang.',
    dampak: 'Antrean lama, saldo tidak akurat (misal Rp50 rb tercatat Rp100 rb), wali tak tahu saldo.',
    req: 'FR-09 s.d. FR-12 (UC-08 s.d. UC-11)',
  },
  {
    id: 'T-04',
    masalah: 'Layanan hanya saat istirahat pagi; staf merangkap mengajar & panitia.',
    dampak: 'Antrean santri panjang & layanan lambat (dampak M-01 & M-03).',
    req: 'NFR-01, NFR-03 (teratasi via M-01 & M-03)',
  },
  {
    id: 'T-05',
    masalah: 'Pencarian santri bergantung ketelitian & nomor induk (banyak nama sama).',
    dampak: 'Risiko salah bayar atau salah entri jika nomor induk keliru.',
    req: 'FR-01, FR-02, NFR-03 (UC-01, UC-02)',
  },
  {
    id: 'T-06',
    masalah: 'Data belum rapi dan sulit diteruskan ke staf penerus.',
    dampak: 'Kesalahan berulang saat pergantian pengurus administrasi.',
    req: 'FR-01, NFR-04 (Database permanen & cadangan)',
  },
];

export function RencanaApsiPage() {
  return (
    <div className="min-w-0 space-y-6">
      {/* 1. Ringkasan Analisis Dokumen APSI */}
      <section className="luxury-card min-w-0 overflow-hidden rounded-2xl">
        <div aria-hidden="true" className="pondok-accent-line h-1 w-full" />
        <div className="space-y-5 p-4 sm:p-6">
          <div className="flex items-start gap-3 border-b border-border/60 pb-4">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#C6A66B]/45 bg-[#123D32] text-[#C6A66B] shadow-sm">
              <FileText className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C6A66B]">
                Kajian Sistem Informasi
              </p>
              <h2 className="text-base font-bold text-foreground">
                A. Ringkasan Analisis Dokumen APSI
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Disarikan langsung dari dokumen Riset User, SRS, Use Case, Activity Diagram, dan DFD Kelompok 4 (STT-NF).
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="luxury-surface-soft rounded-xl p-4 sm:p-5">
              <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-primary">
                1. Objek/Mitra &amp; Pengguna Terlibat
              </h3>
              <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-foreground/90">
                <li>
                  <strong>Mitra:</strong> Bagian Administrasi Pondok Pesantren Ulumul Qur&apos;an Putra (±800 santri KMI, dilayani 4 staf administrasi; narasumber wawancara: Muhammad Riza Zikri).
                </li>
                <li>
                  <strong>Aktor Sistem:</strong> Staf Administrasi (A-01) dan Wali Santri (A-02, hak akses lihat saja / <em>read-only</em>).
                </li>
                <li>
                  <strong>Stakeholder Non-Aktor:</strong> Santri (menyetor pembayaran tunai/tabungan secara langsung ke staf, tidak memegang HP sehingga tidak mengakses aplikasi).
                </li>
              </ul>
            </div>

            <div className="luxury-surface-soft rounded-xl p-4 sm:p-5">
              <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-primary">
                2. Proses Administrasi Saat Ini
              </h3>
              <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-foreground/90">
                <li>
                  <strong>Pembayaran Tunai:</strong> Wali membayar hari Ahad / santri pada istirahat pagi → dicatat manual + kuitansi → disalin ke Google Sheet/Docs/Excel.
                </li>
                <li>
                  <strong>Transfer Virtual Account BSI:</strong> Sudah menggunakan nomor induk santri dan <strong>berjalan otomatis serta relatif lancar</strong> (tidak menjadi masalah utama).
                </li>
                <li>
                  <strong>Tunggakan &amp; Tabungan:</strong> Tunggakan dikirim via WhatsApp satu per satu (1–2 minggu). Tabungan ±800 santri dicatat di buku fisik oleh 2 staf.
                </li>
              </ul>
            </div>
          </div>

          <div className="space-y-3 md:hidden">
            {PROBLEM_ROWS.map((row) => (
              <div
                key={row.id}
                className="luxury-surface-soft space-y-1.5 rounded-xl p-3.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="tabular-nums rounded border border-[#C6A66B]/40 bg-[#123D32] px-2 py-0.5 text-[11px] font-bold text-[#FFFDF8] dark:bg-[#194B3C] dark:text-[#C6A66B]">
                    {row.id}
                  </span>
                  <span className="tabular-nums text-[11px] font-medium text-muted-foreground">
                    {row.req}
                  </span>
                </div>
                <p className="font-bold text-foreground">
                  {row.masalah}
                </p>
                <p className="text-muted-foreground">{row.dampak}</p>
              </div>
            ))}
          </div>

          <div className="hidden w-full overflow-x-auto rounded-xl border border-border/60 md:block">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-[#F2ECE0]/80 dark:bg-[#0B261F]/80 font-bold text-primary">
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Masalah (Fakta Wawancara)</th>
                  <th className="px-4 py-3">Dampak Utama</th>
                  <th className="px-4 py-3">Kebutuhan Sistem (FR/NFR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50 text-foreground/90">
                {PROBLEM_ROWS.map((row) => (
                  <tr
                    key={row.id}
                    className="transition-colors hover:bg-[#F2ECE0]/60 dark:hover:bg-[#16473A]/60"
                  >
                    <td className="tabular-nums px-4 py-3 font-bold text-primary whitespace-nowrap">
                      {row.id}
                    </td>
                    <td className="px-4 py-3 font-medium">{row.masalah}</td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {row.dampak}
                    </td>
                    <td className="tabular-nums px-4 py-3 font-semibold text-primary">
                      {row.req}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* 2. Rencana Halaman & Keterangan Riset vs Usulan */}
      <section className="luxury-card min-w-0 overflow-hidden rounded-2xl p-4 sm:p-6 space-y-5">
        <div className="flex items-start gap-3 border-b border-border/60 pb-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#C6A66B]/40 bg-[#F2ECE0] dark:bg-[#16473A] text-primary">
            <Layers className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-bold text-foreground">
              B. Rencana Halaman Aplikasi SIPONDOK
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Pemetaan halaman berdasarkan Use Case dokumen APSI dan penandaan fitur usulan pendukung.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="luxury-surface-soft rounded-xl p-4 sm:p-5">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-[0.08em] text-primary">
              1. Portal Staf Administrasi (A-01)
            </h3>
            <ul className="space-y-2.5 text-xs leading-relaxed text-foreground/90">
              <li>
                <strong>Dashboard Ringkasan</strong>{' '}
                <span className="font-bold text-primary">
                  [Usulan Navigasi]
                </span>
                : Ringkasan statistik cepat dan akses harian saat jam istirahat pagi.
              </li>
              <li>
                <strong>Data Santri</strong> (UC-01, UC-02): Tambah/perbarui santri dengan nomor induk unik dan pencarian cepat untuk membedakan santri bernama sama.
              </li>
              <li>
                <strong>Pembayaran</strong> (UC-03, UC-04): Catat &amp; sahkan pembayaran tunai (4 bulanan, daftar ulang, kegiatan), cetak kuitansi, serta verifikasi riwayat klaim.
              </li>
              <li>
                <strong>Tunggakan</strong> (UC-05, UC-06, FR-07): Lihat sisa tunggakan santri, kirim informasi tunggakan massal ke wali santri, dan pengingat otomatis jatuh tempo.
              </li>
              <li>
                <strong>Tabungan Santri</strong> (UC-08, UC-09, UC-11): Pencarian saldo cepat, catat setoran/penarikan (validasi tidak melebihi saldo), dan riwayat transaksi.
              </li>
              <li>
                <strong>Analisis &amp; Rencana APSI</strong>{' '}
                <span className="font-bold text-primary">
                  [Usulan Tahap 1]
                </span>
                : Halaman dokumentasi riset dan peta arsitektur proyek.
              </li>
            </ul>
          </div>

          <div className="luxury-surface-soft rounded-xl p-4 sm:p-5">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-[0.08em] text-primary">
              2. Portal Wali Santri (A-02 · Hak Akses Lihat Saja)
            </h3>
            <ul className="space-y-2.5 text-xs leading-relaxed text-foreground/90">
              <li>
                <strong>Beranda Wali</strong>{' '}
                <span className="font-bold text-primary">
                  [Usulan Penyederhanaan NFR-01]
                </span>
                : Tampilan ringkas khusus wali yang kurang paham teknologi — langsung menampilkan ringkasan tunggakan &amp; saldo anak sendiri (NFR-02).
              </li>
              <li>
                <strong>Tunggakan Anak</strong> (UC-07 / FR-08): Melihat jenis tagihan, sisa nominal, batas pembayaran, dan informasi VA BSI.
              </li>
              <li>
                <strong>Tabungan Anak</strong> (UC-10 / FR-11): Melihat saldo tabungan terakhir anak beserta riwayat mutasi tanpa hak ubah/hapus.
              </li>
            </ul>
            <p className="mt-4 rounded-xl border border-[#E5DCCB] bg-[#FFFDF8] dark:border-[#C6A66B]/20 dark:bg-[#0B261F] p-3.5 text-xs leading-relaxed text-muted-foreground">
              <strong className="text-primary">
                Out of Scope (Sesuai Dokumen):
              </strong>{' '}
              Integrasi otomatis API bank Virtual Account BSI, akuntansi lengkap pondok, penggajian, akademik/penilaian, dan pendaftaran santri baru online.
            </p>
          </div>
        </div>
      </section>

      {/* 3. Fondasi Arsitektur Aktif */}
      <section className="luxury-card min-w-0 overflow-hidden rounded-2xl p-4 sm:p-6">
        <div className="flex items-center gap-2.5 border-b border-border/60 pb-3.5">
          <Cpu className="h-4 w-4 text-[#C6A66B]" aria-hidden="true" />
          <h2 className="text-base font-bold text-foreground">
            C. Fondasi Teknologi &amp; Struktur Proyek
          </h2>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          <div className="luxury-card-interactive rounded-xl p-4">
            <p className="font-bold text-primary">
              Frontend &amp; Supabase SDK
            </p>
            <p className="mt-1.5 leading-relaxed text-muted-foreground">
              React.js + TypeScript + Tailwind CSS +{' '}
              <code className="font-semibold">@supabase/supabase-js</code>. Seluruh modul membaca dan menulis langsung ke database online.
            </p>
          </div>
          <div className="luxury-card-interactive rounded-xl p-4">
            <p className="font-bold text-primary">
              Supabase Auth &amp; Server API
            </p>
            <p className="mt-1.5 leading-relaxed text-muted-foreground">
              Autentikasi terkelola Supabase Auth serta rute admin backend (
              <code className="font-semibold">server/routes/supabaseAdminRoutes.ts</code>
              ) dengan Service Role terproteksi.
            </p>
          </div>
          <div className="luxury-card-interactive rounded-xl p-4">
            <p className="font-bold text-primary">
              Database PostgreSQL &amp; Storage
            </p>
            <p className="mt-1.5 leading-relaxed text-muted-foreground">
              Skema relasional PostgreSQL (<code className="font-semibold">supabase/migrations/*</code>) dengan fungsi RPC atomik dan bucket Storage privat <code className="font-semibold">avatars</code>.
            </p>
          </div>
          <div className="luxury-card-interactive rounded-xl p-4">
            <p className="font-bold text-primary">
              Keamanan &amp; Kebijakan RLS
            </p>
            <p className="mt-1.5 leading-relaxed text-muted-foreground">
              Row Level Security (RLS) ketat pada seluruh tabel serta pembatasan akses Admin dan Wali Santri (<code className="font-semibold">wali_user_id</code>).
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
