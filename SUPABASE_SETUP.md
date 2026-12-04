# Panduan Integrasi & Setup Supabase — SIPONDOK

SIPONDOK menggunakan **Supabase** (PostgreSQL Database, Supabase Auth, Supabase Storage, Row Level Security, dan PostgreSQL RPC atomik) sebagai infrastruktur backend online menggantikan MySQL/XAMPP lokal.

---

## 1. Buat Project Supabase Baru

1. Masuk ke [supabase.com](https://supabase.com) dan buat project baru (misalnya `sipondok-pondok`).
2. Pilih region terdekat (disarankan `ap-southeast-1` / Singapore) dan simpan password database dengan aman.
3. Buka **Project Settings → API** dan catat tiga nilai berikut:
   - **Project URL** (`https://<project-ref>.supabase.co`)
   - **`anon` / `publishable` key**
   - **`service_role` key** *(khusus server backend — jangan pernah diekspos ke frontend)*

---

## 2. Jalankan Skema SQL, RLS, RPC & Storage

1. Di dashboard Supabase, buka menu **SQL Editor → New Query**.
2. Salin seluruh isi file `supabase/migrations/202611300001_sipondok_schema.sql`.
3. Klik **Run** hingga selesai tanpa error.

Migrasi tersebut secara otomatis menyiapkan:
- **7 Tabel Relasional**:
  - `public.profiles` (terhubung 1:1 dengan `auth.users` via trigger `handle_new_auth_user`)
  - `public.santri` (terhubung opsional ke `wali_user_id -> profiles.id`)
  - `public.data_tunggakan`
  - `public.data_pembayaran`
  - `public.data_tabungan`
  - `public.log_pengiriman_tunggakan`
  - `public.pengumuman`
- **Fungsi RPC Atomik (`SECURITY DEFINER`)**:
  - `record_pembayaran(...)` — mencatat pembayaran dengan nomor kuitansi berurutan sekaligus memotong sisa tunggakan secara atomik
  - `record_tabungan_transaksi(...)` — mengunci baris `santri` (`FOR UPDATE`), memvalidasi saldo penarikan, lalu menulis ledger tabungan & memperbarui saldo
  - `kirim_pengingat_tunggakan(...)` — memvalidasi nomor WA wali dan mencatat log pengiriman beserta status tagihan
- **Keamanan & Privilege Guard**:
  - `is_admin()` helper + RLS ketat di seluruh 7 tabel
  - Trigger `protect_profile_privileged_fields()` agar pengguna non-admin tidak dapat menaikkan `role` atau mengubah `username`/`jabatan` sendiri
- **Supabase Storage**:
  - Bucket privat `avatars` (maksimal `5 MB`, format `image/jpeg`, `image/png`, `image/webp`) beserta policy upload/baca/hapus

---

## 3. Konfigurasi Variabel Lingkungan (`.env`)

Salin `.env.example` menjadi `.env` di root project lalu isi dengan kredensial project Supabase Anda:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key

SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
```

> **Catatan keamanan:** `SUPABASE_SERVICE_ROLE_KEY` hanya dibaca oleh server Express (`server/routes/supabaseAdminRoutes.ts`) untuk membuat akun Admin perdana dan akun Wali Santri dari menu Manajemen Pengguna. Jangan pernah memberi awalan `VITE_` pada Service Role key.

---

## 4. Verifikasi Status & Buat Admin Perdana

1. Jalankan aplikasi (`npm run dev` atau melalui preview/deployment).
2. Buka tab **Status Supabase** di halaman Login (atau cek `GET /api/supabase/status`) untuk memastikan seluruh 7 tabel dan bucket `avatars` terdeteksi aktif.
3. Jika belum ada akun admin (`needsAdminSetup: true`), gunakan panel **Buat Akun Admin Perdana** di halaman Login untuk mendaftarkan administrator pertama. Setelah satu admin terdaftar, endpoint setup perdana otomatis terkunci permanen (`403 Forbidden`).
4. Login sebagai Admin, lalu:
   - Tambahkan data santri di menu **Data Santri**
   - Buat akun Wali Santri di menu **Manajemen Pengguna** dan tautkan langsung ke data santri terkait (`wali_user_id`)
   - Wali Santri dapat login menggunakan **Username** atau **Email** serta password yang dibuatkan admin.

---

## 5. Deploy ke Vercel

Repository ini sudah dilengkapi **`vercel.json`** dan **`api/index.ts`** agar API backend Express (`/api/supabase/*`, `/api/health`, dan `/supabase-runtime-config.js`) berjalan sebagai Vercel Serverless Function bersama frontend Vite.

1. Di Dashboard Vercel project Anda, buka **Settings → Environment Variables**, lalu tambahkan untuk environment **Production**, **Preview**, dan **Development**:
   - `VITE_SUPABASE_URL` = `https://<project-ref>.supabase.co`
   - `VITE_SUPABASE_ANON_KEY` = Publishable / Anon Key Supabase
   - `SUPABASE_URL` = `https://<project-ref>.supabase.co`
   - `SUPABASE_ANON_KEY` = Publishable / Anon Key Supabase
   - `SUPABASE_SERVICE_ROLE_KEY` = Secret / Service Role Key Supabase *(jangan pakai awalan `VITE_`)*
2. Pastikan **Root Directory** mengarah ke root repo ini dan **Build Command** adalah `npm run build` dengan **Output Directory** `dist`.
3. Setelah menyimpan Environment Variables, lakukan **Redeploy** agar build dan serverless function memuat variabel terbaru.
4. Di Dashboard Supabase → **Authentication → URL Configuration**, tambahkan domain Vercel Anda (`https://nama-app.vercel.app`) ke **Site URL** dan **Redirect URLs**.

