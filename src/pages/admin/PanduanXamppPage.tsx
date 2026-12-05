import { BookOpenCheck, ShieldAlert } from 'lucide-react';

export function PanduanXamppPage() {
  return (
    <div className="min-w-0 space-y-6">
      <section className="luxury-card min-w-0 overflow-hidden rounded-2xl">
        <div aria-hidden="true" className="pondok-accent-line h-1 w-full" />
        <div className="space-y-6 p-4 sm:p-6">
          <div className="flex items-start gap-3 border-b border-[#E5DCCB] pb-4 dark:border-[#C6A66B]/20">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#C6A66B]/45 bg-[#123D32] text-[#C6A66B]">
              <BookOpenCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#762F3B] dark:text-[#E89AA6]">
                Dokumentasi Teknis Pesantren
              </p>
              <h2 className="text-lg font-bold text-[#252822] dark:text-[#F8F5ED]">
                Panduan Setup Database Online Supabase untuk SIPONDOK
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#5A5C52] dark:text-[#C9C2B0]">
                Ikuti langkah-langkah berikut untuk menyiapkan proyek Supabase (PostgreSQL, Auth, Storage, dan RLS) menggunakan file migrasi{' '}
                <code className="rounded bg-[#F2ECE0] px-1.5 py-0.5 text-[11px] font-semibold text-[#123D32] dark:bg-[#16473A] dark:text-[#F8F5ED]">
                  supabase/migrations/202611300001_sipondok_schema.sql
                </code>
                .
              </p>
            </div>
          </div>

          <ol className="space-y-4 text-sm leading-relaxed text-[#252822] dark:text-[#E8E2D4]">
            <li className="luxury-surface-soft rounded-xl p-4 sm:p-5">
              <div className="flex items-start gap-3.5">
                <span className="tabular-nums flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#C6A66B]/55 bg-[#123D32] text-xs font-bold text-[#FFFDF8]">
                  01
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-[#123D32] dark:text-[#F8F5ED]">
                    Buat Project Baru di Dashboard Supabase
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#5A5C52] dark:text-[#C9C2B0]">
                    Masuk ke <strong>supabase.com/dashboard</strong>, klik <strong>New project</strong>, pilih region terdekat (misalnya <em>Southeast Asia (Singapore)</em>), dan simpan password database dengan aman.
                  </p>
                </div>
              </div>
            </li>

            <li className="luxury-surface-soft rounded-xl p-4 sm:p-5">
              <div className="flex items-start gap-3.5">
                <span className="tabular-nums flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#C6A66B]/55 bg-[#123D32] text-xs font-bold text-[#FFFDF8]">
                  02
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-[#123D32] dark:text-[#F8F5ED]">
                    Hubungkan Project Baru di Secrets Google AI Studio (Frontend)
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#5A5C52] dark:text-[#C9C2B0]">
                    Buka <strong>Project Settings → API</strong> di Supabase baru Anda, lalu masukkan dua variabel berikut ke menu <strong>Secrets / Environment Variables</strong> di Google AI Studio (atau file <code className="font-semibold">.env</code> saat lokal):
                  </p>
                  <pre className="mt-2.5 overflow-x-auto rounded-xl border border-[#E5DCCB] bg-[#FFFDF8] p-3.5 text-xs text-[#123D32] dark:border-[#C6A66B]/25 dark:bg-[#0B261F] dark:text-[#F8F5ED]">
{`VITE_SUPABASE_URL=https://PROJECT-REF-BARU.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_... (atau Anon Public Key)`}
                  </pre>
                  <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                    <li>
                      Pastikan nilai <code className="font-semibold">VITE_SUPABASE_URL</code> dan <code className="font-semibold">VITE_SUPABASE_ANON_KEY</code> <strong>tidak tertukar</strong> (URL tidak memakai akhiran <code className="font-semibold">/rest/v1/</code>).
                    </li>
                    <li className="flex items-start gap-1.5 text-[#762F3B] dark:text-[#E89AA6]">
                      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        <strong>Penting:</strong> Jangan pernah memasukkan <code className="font-semibold">service_role</code> atau <code className="font-semibold">secret key</code> ke variabel dengan awalan <code className="font-semibold">VITE_</code>.
                      </span>
                    </li>
                  </ul>
                </div>
              </div>
            </li>

            <li className="luxury-surface-soft rounded-xl p-4 sm:p-5">
              <div className="flex items-start gap-3.5">
                <span className="tabular-nums flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#C6A66B]/55 bg-[#123D32] text-xs font-bold text-[#FFFDF8]">
                  03
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-[#123D32] dark:text-[#F8F5ED]">
                    Uji Koneksi &amp; Konfirmasi Pembuatan 7 Tabel Database
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#5A5C52] dark:text-[#C9C2B0]">
                    Setelah koneksi URL, Key, dan Auth terverifikasi di tab <strong>Status Supabase</strong>, jalankan skrip{' '}
                    <code className="font-semibold text-[#123D32] dark:text-[#F8F5ED]">
                      supabase/migrations/202611300001_sipondok_schema.sql
                    </code>{' '}
                    melalui <strong>SQL Editor</strong> Supabase Dashboard untuk menyiapkan:
                  </p>
                  <ul className="mt-2 list-disc space-y-1.5 pl-5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                    <li>
                      7 tabel PostgreSQL: <code className="font-semibold">profiles</code>,{' '}
                      <code className="font-semibold">santri</code>,{' '}
                      <code className="font-semibold">data_tunggakan</code>,{' '}
                      <code className="font-semibold">data_pembayaran</code>,{' '}
                      <code className="font-semibold">data_tabungan</code>,{' '}
                      <code className="font-semibold">log_pengiriman_tunggakan</code>, dan{' '}
                      <code className="font-semibold">pengumuman</code>.
                    </li>
                    <li>
                      Fungsi transaksi atomik: <code className="font-semibold">record_pembayaran</code>,{' '}
                      <code className="font-semibold">record_tabungan_transaksi</code>, dan{' '}
                      <code className="font-semibold">kirim_pengingat_tunggakan</code>.
                    </li>
                    <li>
                      Aturan keamanan Row Level Security (RLS) dan bucket Storage privat{' '}
                      <code className="font-semibold">avatars</code> untuk foto profil.
                    </li>
                  </ul>
                </div>
              </div>
            </li>

            <li className="luxury-surface-soft rounded-xl p-4 sm:p-5">
              <div className="flex items-start gap-3.5">
                <span className="tabular-nums flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#C6A66B]/55 bg-[#123D32] text-xs font-bold text-[#FFFDF8]">
                  04
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-[#123D32] dark:text-[#F8F5ED]">
                    Buat Akun Admin Pertama &amp; Akun Wali Santri
                  </p>
                  <ul className="mt-2 list-disc space-y-1.5 pl-5 text-xs text-[#5A5C52] dark:text-[#C9C2B0]">
                    <li>
                      Restart server aplikasi setelah mengisi <code className="font-semibold">.env</code>. Buka halaman Login — jika belum ada admin di tabel <code className="font-semibold">profiles</code>, formulir <strong>Buat Akun Admin Pertama</strong> akan otomatis muncul.
                    </li>
                    <li>
                      Setelah masuk sebagai Admin, buat akun <strong>Wali Santri</strong> melalui menu <strong>Manajemen Pengguna</strong> atau <strong>Direktori Wali</strong>, lalu tautkan ke data santri (<code className="font-semibold">wali_user_id</code>).
                    </li>
                    <li>
                      Uji login sebagai Wali Santri untuk memastikan RLS membatasi tampilan hanya untuk data anak yang tertaut dengan akun wali tersebut.
                    </li>
                  </ul>
                </div>
              </div>
            </li>
          </ol>
        </div>
      </section>
    </div>
  );
}
