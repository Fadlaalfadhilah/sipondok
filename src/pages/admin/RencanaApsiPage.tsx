export function RencanaApsiPage() {
  return (
    <div className="min-w-0 space-y-6">
      {/* 1. Ringkasan Analisis Dokumen APSI */}
      <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white p-4 sm:p-6 space-y-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 pb-4 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            A. Ringkasan Analisis Dokumen APSI
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Disarikan langsung dari dokumen Riset User, SRS, Use Case, Activity Diagram, dan DFD Kelompok 4 (STT-NF).
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-800/40">
            <h3 className="text-xs font-semibold text-emerald-900 dark:text-emerald-400">
              1. Objek/Mitra &amp; Pengguna Terlibat
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs text-slate-700 leading-relaxed dark:text-slate-300">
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

          <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-800/40">
            <h3 className="text-xs font-semibold text-emerald-900 dark:text-emerald-400">
              2. Proses Administrasi Saat Ini
            </h3>
            <ul className="mt-2 space-y-1.5 text-xs text-slate-700 leading-relaxed dark:text-slate-300">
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

        <div className="space-y-2.5 md:hidden">
          {[
            {
              id: 'T-01',
              masalah:
                'Pencatatan pembayaran tunai dilakukan 2 kali (manual lalu disalin).',
              dampak:
                'Data salah/tidak tercatat, klaim butuh bukti kuitansi, pekerjaan menumpuk.',
              req: 'FR-03, FR-04 (UC-03, UC-04)',
            },
            {
              id: 'T-02',
              masalah:
                'Info tunggakan sulit disampaikan (cari nomor wali satu per satu).',
              dampak:
                'Butuh 1–2 minggu, risiko salah nama/nominal, komplain saat perpulangan.',
              req: 'FR-05 s.d. FR-08 (UC-05, UC-06, UC-07)',
            },
            {
              id: 'T-03',
              masalah:
                'Tabungan buku fisik (±800 santri oleh 2 staf) rawan salah saldo & hilang.',
              dampak:
                'Antrean lama, saldo tidak akurat (misal Rp50 rb tercatat Rp100 rb), wali tak tahu saldo.',
              req: 'FR-09 s.d. FR-12 (UC-08 s.d. UC-11)',
            },
            {
              id: 'T-04',
              masalah:
                'Layanan hanya saat istirahat pagi; staf merangkap mengajar & panitia.',
              dampak:
                'Antrean santri panjang & layanan lambat (dampak M-01 & M-03).',
              req: 'NFR-01, NFR-03 (teratasi via M-01 & M-03)',
            },
            {
              id: 'T-05',
              masalah:
                'Pencarian santri bergantung ketelitian & nomor induk (banyak nama sama).',
              dampak:
                'Risiko salah bayar atau salah entri jika nomor induk keliru.',
              req: 'FR-01, FR-02, NFR-03 (UC-01, UC-02)',
            },
            {
              id: 'T-06',
              masalah:
                'Data belum rapi dan sulit diteruskan ke staf penerus.',
              dampak:
                'Kesalahan berulang saat pergantian pengurus administrasi.',
              req: 'FR-01, NFR-04 (Database permanen & cadangan)',
            },
          ].map((row) => (
            <div
              key={row.id}
              className="rounded-lg border border-slate-200 p-3 text-xs space-y-1 dark:border-slate-800"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                  {row.id}
                </span>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {row.req}
                </span>
              </div>
              <p className="font-medium text-slate-900 dark:text-slate-100">
                {row.masalah}
              </p>
              <p className="text-slate-600 dark:text-slate-400">{row.dampak}</p>
            </div>
          ))}
        </div>

        <div className="hidden md:block w-full overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                <th className="px-4 py-2.5">ID</th>
                <th className="px-4 py-2.5">Masalah (Fakta Wawancara)</th>
                <th className="px-4 py-2.5">Dampak Utama</th>
                <th className="px-4 py-2.5">Kebutuhan Sistem (FR/NFR)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700 dark:divide-slate-800 dark:text-slate-300">
              <tr>
                <td className="px-4 py-2.5 font-mono font-semibold">T-01</td>
                <td className="px-4 py-2.5">Pencatatan pembayaran tunai dilakukan 2 kali (manual lalu disalin).</td>
                <td className="px-4 py-2.5">Data salah/tidak tercatat, klaim butuh bukti kuitansi, pekerjaan menumpuk.</td>
                <td className="px-4 py-2.5 font-mono">FR-03, FR-04 (UC-03, UC-04)</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-mono font-semibold">T-02</td>
                <td className="px-4 py-2.5">Info tunggakan sulit disampaikan (cari nomor wali satu per satu).</td>
                <td className="px-4 py-2.5">Butuh 1–2 minggu, risiko salah nama/nominal, komplain saat perpulangan.</td>
                <td className="px-4 py-2.5 font-mono">FR-05 s.d. FR-08 (UC-05, UC-06, UC-07)</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-mono font-semibold">T-03</td>
                <td className="px-4 py-2.5">Tabungan buku fisik (±800 santri oleh 2 staf) rawan salah saldo &amp; hilang.</td>
                <td className="px-4 py-2.5">Antrean lama, saldo tidak akurat (misal Rp50 rb tercatat Rp100 rb), wali tak tahu saldo.</td>
                <td className="px-4 py-2.5 font-mono">FR-09 s.d. FR-12 (UC-08 s.d. UC-11)</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-mono font-semibold">T-04</td>
                <td className="px-4 py-2.5">Layanan hanya saat istirahat pagi; staf merangkap mengajar &amp; panitia.</td>
                <td className="px-4 py-2.5">Antrean santri panjang &amp; layanan lambat (dampak M-01 &amp; M-03).</td>
                <td className="px-4 py-2.5 font-mono">NFR-01, NFR-03 (teratasi via M-01 &amp; M-03)</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-mono font-semibold">T-05</td>
                <td className="px-4 py-2.5">Pencarian santri bergantung ketelitian &amp; nomor induk (banyak nama sama).</td>
                <td className="px-4 py-2.5">Risiko salah bayar atau salah entri jika nomor induk keliru.</td>
                <td className="px-4 py-2.5 font-mono">FR-01, FR-02, NFR-03 (UC-01, UC-02)</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-mono font-semibold">T-06</td>
                <td className="px-4 py-2.5">Data belum rapi dan sulit diteruskan ke staf penerus.</td>
                <td className="px-4 py-2.5">Kesalahan berulang saat pergantian pengurus administrasi.</td>
                <td className="px-4 py-2.5 font-mono">FR-01, NFR-04 (Database permanen &amp; cadangan)</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. Rencana Halaman & Keterangan Riset vs Usulan */}
      <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white p-4 sm:p-6 space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 pb-4 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            B. Rencana Halaman Aplikasi SIPONDOK
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Pemetaan halaman berdasarkan Use Case dokumen APSI dan penandaan fitur usulan pendukung.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div>
            <h3 className="text-xs font-semibold text-emerald-900 mb-2 dark:text-emerald-400">
              1. Portal Staf Administrasi (A-01)
            </h3>
            <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
              <li>
                <strong>Dashboard Ringkasan</strong>{' '}
                <span className="text-amber-700 font-medium dark:text-amber-400">[Usulan Navigasi]</span>: Ringkasan statistik cepat dan akses harian saat jam istirahat pagi.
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
                <span className="text-amber-700 font-medium dark:text-amber-400">[Usulan Tahap 1]</span>: Halaman dokumentasi riset dan peta arsitektur proyek.
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-emerald-900 mb-2 dark:text-emerald-400">
              2. Portal Wali Santri (A-02 · Hak Akses Lihat Saja)
            </h3>
            <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
              <li>
                <strong>Beranda Wali</strong>{' '}
                <span className="text-amber-700 font-medium dark:text-amber-400">[Usulan Penyederhanaan NFR-01]</span>: Tampilan ringkas khusus wali yang kurang paham teknologi — langsung menampilkan ringkasan tunggakan &amp; saldo anak sendiri (NFR-02).
              </li>
              <li>
                <strong>Tunggakan Anak</strong> (UC-07 / FR-08): Melihat jenis tagihan, sisa nominal, batas pembayaran, dan informasi VA BSI.
              </li>
              <li>
                <strong>Tabungan Anak</strong> (UC-10 / FR-11): Melihat saldo tabungan terakhir anak beserta riwayat mutasi tanpa hak ubah/hapus.
              </li>
            </ul>
            <p className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
              <strong>Out of Scope (Sesuai Dokumen):</strong> Integrasi otomatis API bank Virtual Account BSI, akuntansi lengkap pondok, penggajian, akademik/penilaian, dan pendaftaran santri baru online.
            </p>
          </div>
        </div>
      </section>

      {/* 3. Fondasi Arsitektur Aktif */}
      <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          C. Fondasi Teknologi &amp; Struktur Proyek
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          <div className="rounded-lg border border-slate-200 p-3.5 dark:border-slate-800">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              Frontend &amp; Supabase SDK
            </p>
            <p className="mt-1 text-slate-600 dark:text-slate-400">
              React.js + TypeScript + Tailwind CSS + <code className="font-mono">@supabase/supabase-js</code>. Seluruh modul membaca dan menulis langsung ke database online.
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 p-3.5 dark:border-slate-800">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              Supabase Auth &amp; Server API
            </p>
            <p className="mt-1 text-slate-600 dark:text-slate-400">
              Autentikasi terkelola Supabase Auth serta rute admin backend (<code className="font-mono">server/routes/supabaseAdminRoutes.ts</code>) dengan Service Role terproteksi.
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 p-3.5 dark:border-slate-800">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              Database PostgreSQL &amp; Storage
            </p>
            <p className="mt-1 text-slate-600 dark:text-slate-400">
              Skema relasional PostgreSQL (<code className="font-mono">supabase/migrations/*</code>) dengan fungsi RPC atomik dan bucket Storage privat <code className="font-mono">avatars</code>.
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 p-3.5 dark:border-slate-800">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              Keamanan &amp; Kebijakan RLS
            </p>
            <p className="mt-1 text-slate-600 dark:text-slate-400">
              Row Level Security (RLS) ketat pada seluruh tabel serta pembatasan akses Admin dan Wali Santri (<code className="font-mono">wali_user_id</code>).
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
