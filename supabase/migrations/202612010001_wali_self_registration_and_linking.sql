-- ============================================================================
-- SIPONDOK — Migrasi Pendaftaran Mandiri & Penautan Aman Wali Santri
-- ============================================================================
-- Ketentuan Keamanan & Integritas Data:
--   1. Tidak menghapus atau mereset data yang sudah ada.
--   2. Tidak mengubah akun Admin yang sudah terdaftar.
--   3. Pendaftaran mandiri hanya pernah boleh menetapkan role = 'wali_santri'.
--   4. Penautan wali ke santri wajib melalui verifikasi kode pondok atau
--      persetujuan eksplisit Staf Administrasi (tidak pernah cukup hanya NIS).
-- ============================================================================

-- 1. Pastikan RLS & proteksi kolom sensitif pada public.profiles aktif untuk INSERT & UPDATE
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.protect_profile_privileged_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.role() IN ('authenticated', 'anon') AND NOT public.is_admin() THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.id IS DISTINCT FROM auth.uid() THEN
        RAISE EXCEPTION 'Pengguna hanya boleh membuat profil untuk dirinya sendiri.';
      END IF;
      IF NEW.role IS DISTINCT FROM 'wali_santri' THEN
        RAISE EXCEPTION 'Pendaftaran mandiri hanya diizinkan untuk peran wali_santri.';
      END IF;
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.id IS DISTINCT FROM OLD.id THEN
        RAISE EXCEPTION 'Tidak diizinkan mengubah ID profil.';
      END IF;
      IF NEW.role IS DISTINCT FROM OLD.role THEN
        RAISE EXCEPTION 'Tidak diizinkan mengubah peran akun.';
      END IF;
      IF NEW.username IS DISTINCT FROM OLD.username THEN
        RAISE EXCEPTION 'Tidak diizinkan mengubah username secara langsung.';
      END IF;
      IF NEW.jabatan IS DISTINCT FROM OLD.jabatan THEN
        RAISE EXCEPTION 'Tidak diizinkan mengubah jabatan akun.';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_fields ON public.profiles;
CREATE TRIGGER trg_protect_profile_fields
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_privileged_fields();

DROP POLICY IF EXISTS profiles_insert_policy ON public.profiles;
CREATE POLICY profiles_insert_policy ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (
    id = auth.uid()
    AND role = 'wali_santri'
  );

-- 2. Tambahkan kolom kode verifikasi pondok pada tabel public.santri
--    Catatan: santri_select_policy tetap membatasi baca hanya untuk Admin atau wali yang sudah tertaut,
--    sehingga kode_verifikasi tidak pernah bocor ke wali yang belum terhubung.
ALTER TABLE public.santri
  ADD COLUMN IF NOT EXISTS kode_verifikasi text,
  ADD COLUMN IF NOT EXISTS kode_verifikasi_dibuat_pada timestamptz;

CREATE INDEX IF NOT EXISTS idx_santri_kode_verifikasi
  ON public.santri (kode_verifikasi)
  WHERE kode_verifikasi IS NOT NULL;

-- 3. Buat tabel pengajuan_wali_santri untuk mencatat permintaan hubungan & verifikasi wali-santri
CREATE TABLE IF NOT EXISTS public.pengajuan_wali_santri (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  wali_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  santri_id bigint REFERENCES public.santri(id) ON DELETE CASCADE,
  nomor_induk_input text NOT NULL CHECK (char_length(btrim(nomor_induk_input)) >= 2),
  metode_verifikasi text NOT NULL DEFAULT 'kode_verifikasi'
    CHECK (metode_verifikasi IN ('kode_verifikasi', 'persetujuan_admin')),
  kode_terverifikasi boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'menunggu'
    CHECK (status IN ('menunggu', 'disetujui', 'ditolak')),
  catatan_wali text,
  catatan_admin text,
  diproses_oleh uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  diproses_pada timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pengajuan_wali_user_id
  ON public.pengajuan_wali_santri (wali_user_id);

CREATE INDEX IF NOT EXISTS idx_pengajuan_santri_id
  ON public.pengajuan_wali_santri (santri_id);

CREATE INDEX IF NOT EXISTS idx_pengajuan_status
  ON public.pengajuan_wali_santri (status, created_at DESC);

-- Cegah duplikasi pengajuan aktif (menunggu/disetujui) untuk pasangan wali & santri yang sama
CREATE UNIQUE INDEX IF NOT EXISTS uq_pengajuan_wali_santri_aktif
  ON public.pengajuan_wali_santri (wali_user_id, santri_id)
  WHERE santri_id IS NOT NULL AND status IN ('menunggu', 'disetujui');

DROP TRIGGER IF EXISTS trg_pengajuan_wali_updated_at ON public.pengajuan_wali_santri;
CREATE TRIGGER trg_pengajuan_wali_updated_at
  BEFORE UPDATE ON public.pengajuan_wali_santri
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Row Level Security (RLS) pada public.pengajuan_wali_santri
ALTER TABLE public.pengajuan_wali_santri ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pengajuan_wali_select_policy ON public.pengajuan_wali_santri;
CREATE POLICY pengajuan_wali_select_policy ON public.pengajuan_wali_santri
  FOR SELECT TO authenticated
  USING (wali_user_id = auth.uid() OR public.is_admin());

-- Klien wali tidak boleh menyisipkan status 'disetujui' atau menandai kode_terverifikasi = true secara langsung.
-- Pengajuan resmi diproses melalui endpoint backend terautentikasi yang memverifikasi NIS + kode pondok.
DROP POLICY IF EXISTS pengajuan_wali_insert_policy ON public.pengajuan_wali_santri;
CREATE POLICY pengajuan_wali_insert_policy ON public.pengajuan_wali_santri
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_admin()
    OR (
      wali_user_id = auth.uid()
      AND status = 'menunggu'
      AND kode_terverifikasi = false
      AND diproses_oleh IS NULL
      AND diproses_pada IS NULL
    )
  );

DROP POLICY IF EXISTS pengajuan_wali_update_policy ON public.pengajuan_wali_santri;
CREATE POLICY pengajuan_wali_update_policy ON public.pengajuan_wali_santri
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS pengajuan_wali_delete_policy ON public.pengajuan_wali_santri;
CREATE POLICY pengajuan_wali_delete_policy ON public.pengajuan_wali_santri
  FOR DELETE TO authenticated
  USING (public.is_admin());

-- 5. Pastikan RLS tabel data santri & keuangan tetap terkunci per wali_user_id = auth.uid()
--    (Policy dari migrasi awal tetap dipertahankan tanpa memberi akses ke santri milik wali lain)
