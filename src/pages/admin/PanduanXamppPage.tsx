export function PanduanXamppPage() {
  return (
    <div className="min-w-0 space-y-6">
      <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white p-4 sm:p-6 space-y-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 pb-4 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Panduan Setup Database Online Supabase untuk SIPONDOK
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Ikuti langkah-langkah berikut untuk menyiapkan proyek Supabase (PostgreSQL, Auth, Storage, dan RLS) menggunakan file migrasi{' '}
            <code className="font-mono">
              supabase/migrations/202611300001_sipondok_schema.sql
            </code>
            .
          </p>
        </div>

        <ol className="space-y-4 text-sm text-slate-700 leading-relaxed dark:text-slate-300">
          <li className="rounded-lg border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-800/40">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              1. Buat Project Baru di Dashboard Supabase
            </p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Masuk ke <strong>supabase.com/dashboard</strong>, klik <strong>New project</strong>, pilih region terdekat (misalnya <em>Southeast Asia (Singapore)</em>), dan simpan password database dengan aman.
            </p>
          </li>

          <li className="rounded-lg border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-800/40">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              2. Jalankan Skrip SQL Schema, RLS, RPC &amp; Storage
            </p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Buka menu <strong>SQL Editor</strong> di Supabase Dashboard, salin seluruh isi file{' '}
              <code className="font-mono">
                supabase/migrations/202611300001_sipondok_schema.sql
              </code>
              , lalu klik <strong>Run</strong>. Skrip ini otomatis membuat:
            </p>
            <ul className="mt-1.5 list-disc pl-5 space-y-1 text-xs text-slate-600 dark:text-slate-400">
              <li>
                7 tabel PostgreSQL: <code className="font-mono">profiles</code>,{' '}
                <code className="font-mono">santri</code>,{' '}
                <code className="font-mono">data_tunggakan</code>,{' '}
                <code className="font-mono">data_pembayaran</code>,{' '}
                <code className="font-mono">data_tabungan</code>,{' '}
                <code className="font-mono">log_pengiriman_tunggakan</code>, dan{' '}
                <code className="font-mono">pengumuman</code>.
              </li>
              <li>
                Fungsi transaksi atomik: <code className="font-mono">record_pembayaran</code>,{' '}
                <code className="font-mono">record_tabungan_transaksi</code>, dan{' '}
                <code className="font-mono">kirim_pengingat_tunggakan</code>.
              </li>
              <li>
                Aturan keamanan Row Level Security (RLS) dan bucket Storage privat{' '}
                <code className="font-mono">avatars</code> untuk foto profil.
              </li>
            </ul>
          </li>

          <li className="rounded-lg border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-800/40">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              3. Salin API Keys ke File <code className="font-mono">.env</code>
            </p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Buka <strong>Project Settings → API</strong> di Supabase, lalu salin URL, Anon Key, dan Service Role Key ke file <code className="font-mono">.env</code> di root proyek (mengacu pada <code className="font-mono">.env.example</code>):
            </p>
            <pre className="mt-2 overflow-x-auto rounded-md border border-slate-200 bg-white p-3 font-mono text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
{`VITE_SUPABASE_URL=https://PROJECT-REF.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...
SUPABASE_URL=https://PROJECT-REF.supabase.co
SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...`}
            </pre>
            <p className="mt-1.5 text-xs text-amber-800 dark:text-amber-300">
              Penting: Jangan pernah menaruh <code className="font-mono">SUPABASE_SERVICE_ROLE_KEY</code> dengan awalan <code className="font-mono">VITE_</code>.
            </p>
          </li>

          <li className="rounded-lg border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-800/40">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              4. Buat Akun Admin Pertama &amp; Akun Wali Santri
            </p>
            <ul className="mt-1.5 list-disc pl-5 space-y-1 text-xs text-slate-600 dark:text-slate-400">
              <li>
                Restart server aplikasi setelah mengisi <code className="font-mono">.env</code>. Buka halaman Login — jika belum ada admin di tabel <code className="font-mono">profiles</code>, formulir <strong>Buat Akun Admin Pertama</strong> akan otomatis muncul.
              </li>
              <li>
                Setelah masuk sebagai Admin, buat akun <strong>Wali Santri</strong> melalui menu <strong>Manajemen Pengguna</strong> atau <strong>Direktori Wali</strong>, lalu tautkan ke data santri (<code className="font-mono">wali_user_id</code>).
              </li>
              <li>
                Uji login sebagai Wali Santri untuk memastikan RLS membatasi tampilan hanya untuk data anak yang tertaut dengan akun wali tersebut.
              </li>
            </ul>
          </li>
        </ol>
      </section>
    </div>
  );
}
