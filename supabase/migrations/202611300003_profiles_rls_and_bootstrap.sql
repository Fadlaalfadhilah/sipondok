-- ============================================================================
-- SIPONDOK — Perbaikan RLS Tabel profiles & Bootstrap Admin Pertama (Sekali Pakai)
-- Jalankan file ini di Supabase Dashboard -> SQL Editor setelah meninjau isinya.
-- ============================================================================

-- 1. Pastikan Row-Level Security (RLS) tetap aktif pada public.profiles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- 2. Perkuat trigger proteksi kolom sensitif agar berlaku saat INSERT maupun UPDATE
--    Pengguna biasa (authenticated/anon) tidak pernah boleh menetapkan role = 'admin' dari client.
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
        RAISE EXCEPTION 'Tidak diizinkan membuat profil dengan peran admin dari sisi klien.';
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

-- 3. Policy RLS tabel profiles:
--    - SELECT: pengguna hanya melihat profil miliknya atau admin melihat semua
--    - INSERT: pengguna terautentikasi hanya boleh membuat profil miliknya sendiri dengan role default 'wali_santri'
--    - UPDATE: pengguna hanya boleh memperbarui profil miliknya atau admin memperbarui sesuai wewenang
DROP POLICY IF EXISTS profiles_select_policy ON public.profiles;
CREATE POLICY profiles_select_policy ON public.profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS profiles_insert_policy ON public.profiles;
CREATE POLICY profiles_insert_policy ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (
    id = auth.uid()
    AND role = 'wali_santri'
  );

DROP POLICY IF EXISTS profiles_update_policy ON public.profiles;
CREATE POLICY profiles_update_policy ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid() OR public.is_admin())
  WITH CHECK (id = auth.uid() OR public.is_admin());

-- 4. Fungsi Bootstrap Admin Pertama (Hanya dapat dipanggil sekali oleh backend service_role)
CREATE OR REPLACE FUNCTION public.bootstrap_first_admin(
  p_user_id uuid,
  p_nama_lengkap text,
  p_username text,
  p_email text DEFAULT NULL,
  p_no_wa text DEFAULT NULL,
  p_jabatan text DEFAULT 'Kepala Tata Usaha & Bendahara Pondok'
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_auth_email text;
  v_clean_username text;
  v_clean_nama text;
  v_result public.profiles;
BEGIN
  -- Kunci transaksi agar bootstrap admin pertama bersifat atomik (tidak bisa balapan)
  PERFORM pg_advisory_xact_lock(918273645);

  IF EXISTS (SELECT 1 FROM public.profiles WHERE role = 'admin') THEN
    RAISE EXCEPTION 'Akun admin pertama sudah terdaftar. Bootstrap sekali pakai telah terkunci.';
  END IF;

  SELECT email INTO v_auth_email
  FROM auth.users
  WHERE id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Akun Supabase Auth tidak ditemukan untuk user ID tersebut.';
  END IF;

  v_clean_nama := btrim(COALESCE(p_nama_lengkap, ''));
  IF char_length(v_clean_nama) < 2 THEN
    RAISE EXCEPTION 'Nama lengkap admin minimal 2 karakter.';
  END IF;

  v_clean_username := lower(btrim(COALESCE(p_username, '')));
  IF v_clean_username !~ '^[a-z0-9._-]{3,50}$' THEN
    RAISE EXCEPTION 'Format username tidak valid.';
  END IF;

  INSERT INTO public.profiles (
    id,
    nama_lengkap,
    username,
    email,
    no_wa,
    role,
    jabatan
  )
  VALUES (
    p_user_id,
    v_clean_nama,
    v_clean_username,
    COALESCE(NULLIF(btrim(COALESCE(p_email, '')), ''), v_auth_email),
    NULLIF(btrim(COALESCE(p_no_wa, '')), ''),
    'admin',
    COALESCE(NULLIF(btrim(COALESCE(p_jabatan, '')), ''), 'Kepala Tata Usaha & Bendahara Pondok')
  )
  ON CONFLICT (id) DO UPDATE SET
    nama_lengkap = EXCLUDED.nama_lengkap,
    username = EXCLUDED.username,
    email = EXCLUDED.email,
    no_wa = EXCLUDED.no_wa,
    role = 'admin',
    jabatan = EXCLUDED.jabatan,
    updated_at = now()
  RETURNING * INTO v_result;

  RETURN v_result;
END;
$$;

-- Tutup akses langsung RPC ini dari publik/klien frontend; hanya backend server (service_role) yang boleh memanggilnya.
REVOKE ALL ON FUNCTION public.bootstrap_first_admin(uuid, text, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bootstrap_first_admin(uuid, text, text, text, text, text) TO service_role;
