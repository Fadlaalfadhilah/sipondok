-- ============================================================================
-- SIPONDOK — PostgreSQL Schema, RLS, Atomic RPCs & Storage Migration (Supabase)
-- Pondok Pesantren Ulumul Qur'an Putra
-- ============================================================================

-- 1. Sequence untuk nomor kuitansi unik
CREATE SEQUENCE IF NOT EXISTS public.kuitansi_seq START 1001;

-- 2. Tabel Utama

-- 2a. Profiles (terhubung 1:1 dengan auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nama_lengkap text NOT NULL CHECK (char_length(btrim(nama_lengkap)) >= 2),
  username text NOT NULL UNIQUE CHECK (char_length(btrim(username)) >= 3),
  email text,
  no_wa text,
  role text NOT NULL DEFAULT 'wali_santri' CHECK (role IN ('admin', 'wali_santri')),
  jabatan text,
  foto_profil text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profiles_username_lower ON public.profiles (lower(username));
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles (role);
CREATE INDEX IF NOT EXISTS idx_profiles_email_lower ON public.profiles (lower(email));

-- 2b. Santri
CREATE TABLE IF NOT EXISTS public.santri (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nomor_induk text NOT NULL UNIQUE CHECK (char_length(btrim(nomor_induk)) >= 2),
  nama_santri text NOT NULL CHECK (char_length(btrim(nama_santri)) >= 2),
  kelas text NOT NULL,
  nama_wali text NOT NULL,
  no_wa_wali text NOT NULL,
  wali_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  saldo_tabungan numeric(14,2) NOT NULL DEFAULT 0 CHECK (saldo_tabungan >= 0),
  status_aktif text NOT NULL DEFAULT 'aktif' CHECK (status_aktif IN ('aktif', 'lulus', 'nonaktif')),
  foto_santri text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_santri_wali_user_id ON public.santri (wali_user_id);
CREATE INDEX IF NOT EXISTS idx_santri_status_aktif ON public.santri (status_aktif);

-- 2c. Data Tunggakan
CREATE TABLE IF NOT EXISTS public.data_tunggakan (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  santri_id bigint NOT NULL REFERENCES public.santri(id) ON DELETE RESTRICT,
  jenis_tagihan text NOT NULL CHECK (
    jenis_tagihan IN (
      'Pembayaran 4 Bulanan',
      'Daftar Ulang Tahunan',
      'Kegiatan Panggung',
      'Ujian',
      'Lainnya'
    )
  ),
  keterangan text NOT NULL,
  nominal_tagihan numeric(14,2) NOT NULL CHECK (nominal_tagihan > 0),
  sisa_nominal numeric(14,2) NOT NULL CHECK (sisa_nominal >= 0),
  batas_pembayaran date NOT NULL,
  status_lunas text NOT NULL DEFAULT 'belum_lunas' CHECK (status_lunas IN ('belum_lunas', 'sebagian', 'lunas')),
  status_pengiriman text NOT NULL DEFAULT 'belum_dikirim' CHECK (status_pengiriman IN ('belum_dikirim', 'terkirim', 'gagal_kontak')),
  terakhir_dikirim date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tunggakan_santri_id ON public.data_tunggakan (santri_id);
CREATE INDEX IF NOT EXISTS idx_tunggakan_status_lunas ON public.data_tunggakan (status_lunas);
CREATE INDEX IF NOT EXISTS idx_tunggakan_batas ON public.data_tunggakan (batas_pembayaran);

-- 2d. Data Pembayaran
CREATE TABLE IF NOT EXISTS public.data_pembayaran (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nomor_kuitansi text NOT NULL UNIQUE,
  santri_id bigint NOT NULL REFERENCES public.santri(id) ON DELETE RESTRICT,
  tunggakan_id bigint REFERENCES public.data_tunggakan(id) ON DELETE SET NULL,
  jenis_pembayaran text NOT NULL,
  metode_pembayaran text NOT NULL CHECK (metode_pembayaran IN ('Tunai', 'Virtual Account BSI')),
  nominal numeric(14,2) NOT NULL CHECK (nominal > 0),
  tanggal_bayar date NOT NULL,
  status_verifikasi text NOT NULL DEFAULT 'sah' CHECK (status_verifikasi IN ('sah', 'ditolak')),
  alasan_penolakan text,
  dicatat_oleh uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pembayaran_santri_id ON public.data_pembayaran (santri_id);
CREATE INDEX IF NOT EXISTS idx_pembayaran_tunggakan_id ON public.data_pembayaran (tunggakan_id);
CREATE INDEX IF NOT EXISTS idx_pembayaran_tanggal ON public.data_pembayaran (tanggal_bayar DESC, id DESC);

-- 2e. Data Tabungan (Ledger Mutasi)
CREATE TABLE IF NOT EXISTS public.data_tabungan (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  santri_id bigint NOT NULL REFERENCES public.santri(id) ON DELETE RESTRICT,
  jenis_transaksi text NOT NULL CHECK (jenis_transaksi IN ('setoran', 'penarikan')),
  nominal numeric(14,2) NOT NULL CHECK (nominal > 0),
  saldo_sebelumnya numeric(14,2) NOT NULL CHECK (saldo_sebelumnya >= 0),
  saldo_baru numeric(14,2) NOT NULL CHECK (saldo_baru >= 0),
  tanggal_transaksi date NOT NULL DEFAULT CURRENT_DATE,
  keterangan text,
  dicatat_oleh uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tabungan_santri_id ON public.data_tabungan (santri_id);
CREATE INDEX IF NOT EXISTS idx_tabungan_tanggal ON public.data_tabungan (tanggal_transaksi DESC, id DESC);

-- 2f. Log Pengiriman Tunggakan
CREATE TABLE IF NOT EXISTS public.log_pengiriman_tunggakan (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tunggakan_id bigint NOT NULL REFERENCES public.data_tunggakan(id) ON DELETE CASCADE,
  santri_id bigint NOT NULL REFERENCES public.santri(id) ON DELETE CASCADE,
  no_wa_tujuan text NOT NULL,
  tipe_pesan text NOT NULL CHECK (tipe_pesan IN ('informasi_bulanan', 'pengingat_otomatis')),
  isi_pesan text NOT NULL,
  status_kirim text NOT NULL CHECK (status_kirim IN ('terkirim', 'gagal')),
  catatan_error text,
  dikirim_pada date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_log_tunggakan_id ON public.log_pengiriman_tunggakan (tunggakan_id);
CREATE INDEX IF NOT EXISTS idx_log_santri_id ON public.log_pengiriman_tunggakan (santri_id);
CREATE INDEX IF NOT EXISTS idx_log_dikirim_pada ON public.log_pengiriman_tunggakan (dikirim_pada DESC, id DESC);

-- 2g. Pengumuman Pondok
CREATE TABLE IF NOT EXISTS public.pengumuman (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tanggal date NOT NULL DEFAULT CURRENT_DATE,
  judul text NOT NULL CHECK (char_length(btrim(judul)) >= 2),
  isi text NOT NULL CHECK (char_length(btrim(isi)) >= 3),
  kategori text NOT NULL DEFAULT 'Informasi' CHECK (kategori IN ('Informasi', 'Pembayaran', 'Kegiatan')),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pengumuman_tanggal ON public.pengumuman (tanggal DESC, id DESC);

-- 3. Trigger Helper Functions

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_santri_updated_at ON public.santri;
CREATE TRIGGER trg_santri_updated_at
  BEFORE UPDATE ON public.santri
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_tunggakan_updated_at ON public.data_tunggakan;
CREATE TRIGGER trg_tunggakan_updated_at
  BEFORE UPDATE ON public.data_tunggakan
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_pengumuman_updated_at ON public.pengumuman;
CREATE TRIGGER trg_pengumuman_updated_at
  BEFORE UPDATE ON public.pengumuman
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Helper cek role admin (SECURITY DEFINER agar terhindar rekursi RLS)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
  );
$$;

-- Trigger saat user baru dibuat di auth.users -> selalu default role 'wali_santri'
-- Promosi menjadi 'admin' hanya boleh melalui service_role backend atau SQL Editor.
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_base_username text;
  v_username text;
  v_nama text;
  v_suffix int := 0;
BEGIN
  v_base_username := lower(regexp_replace(
    COALESCE(
      NULLIF(btrim(NEW.raw_user_meta_data ->> 'username'), ''),
      NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
      'user_' || left(NEW.id::text, 8)
    ),
    '[^a-zA-Z0-9._-]',
    '',
    'g'
  ));

  IF char_length(v_base_username) < 3 THEN
    v_base_username := 'user_' || left(NEW.id::text, 8);
  END IF;

  v_username := v_base_username;
  WHILE EXISTS (SELECT 1 FROM public.profiles WHERE lower(username) = lower(v_username)) LOOP
    v_suffix := v_suffix + 1;
    v_username := v_base_username || '_' || v_suffix::text;
  END LOOP;

  v_nama := COALESCE(
    NULLIF(btrim(NEW.raw_user_meta_data ->> 'nama_lengkap'), ''),
    v_username
  );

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
    NEW.id,
    v_nama,
    v_username,
    NEW.email,
    NULLIF(btrim(NEW.raw_user_meta_data ->> 'no_wa'), ''),
    'wali_santri',
    'Wali Santri'
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- Proteksi kolom sensitif pada public.profiles agar user biasa tidak bisa eskalasi role
CREATE OR REPLACE FUNCTION public.protect_profile_privileged_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.role() IN ('authenticated', 'anon') AND NOT public.is_admin() THEN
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
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_fields ON public.profiles;
CREATE TRIGGER trg_protect_profile_fields
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_privileged_fields();

-- 4. Atomic Financial RPC Functions

-- 4a. Catat Pembayaran & Update Tunggakan secara atomik
CREATE OR REPLACE FUNCTION public.record_pembayaran(
  p_santri_id bigint,
  p_tunggakan_id bigint DEFAULT NULL,
  p_jenis_pembayaran text DEFAULT 'Pembayaran 4 Bulanan',
  p_metode_pembayaran text DEFAULT 'Tunai',
  p_nominal numeric DEFAULT 0,
  p_tanggal_bayar date DEFAULT CURRENT_DATE,
  p_status_verifikasi text DEFAULT 'sah',
  p_alasan_penolakan text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_santri public.santri%ROWTYPE;
  v_tunggakan public.data_tunggakan%ROWTYPE;
  v_new_sisa numeric(14,2);
  v_new_status text;
  v_seq bigint;
  v_prefix text;
  v_kuitansi text;
  v_inserted public.data_pembayaran%ROWTYPE;
  v_petugas_nama text;
BEGIN
  v_admin_id := auth.uid();
  IF v_admin_id IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Akses ditolak: hanya staf administrasi yang dapat mencatat pembayaran.';
  END IF;

  IF p_nominal IS NULL OR p_nominal <= 0 THEN
    RAISE EXCEPTION 'Nominal pembayaran harus lebih dari Rp0.';
  END IF;

  IF p_metode_pembayaran NOT IN ('Tunai', 'Virtual Account BSI') THEN
    RAISE EXCEPTION 'Metode pembayaran tidak valid.';
  END IF;

  IF p_status_verifikasi NOT IN ('sah', 'ditolak') THEN
    RAISE EXCEPTION 'Status verifikasi tidak valid.';
  END IF;

  SELECT * INTO v_santri
  FROM public.santri
  WHERE id = p_santri_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Data santri tidak ditemukan.';
  END IF;

  IF p_tunggakan_id IS NOT NULL THEN
    SELECT * INTO v_tunggakan
    FROM public.data_tunggakan
    WHERE id = p_tunggakan_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Data tunggakan tidak ditemukan.';
    END IF;

    IF v_tunggakan.santri_id <> p_santri_id THEN
      RAISE EXCEPTION 'Tagihan tunggakan bukan milik santri yang dipilih.';
    END IF;

    IF p_status_verifikasi = 'sah' THEN
      IF p_nominal > v_tunggakan.sisa_nominal THEN
        RAISE EXCEPTION 'Nominal pembayaran melebihi sisa tunggakan (Rp%).', trim(to_char(v_tunggakan.sisa_nominal, 'FM999G999G999G999'));
      END IF;

      v_new_sisa := GREATEST(0, v_tunggakan.sisa_nominal - p_nominal);
      IF v_new_sisa <= 0 THEN
        v_new_status := 'lunas';
      ELSIF v_new_sisa < v_tunggakan.nominal_tagihan THEN
        v_new_status := 'sebagian';
      ELSE
        v_new_status := 'belum_lunas';
      END IF;

      UPDATE public.data_tunggakan
      SET sisa_nominal = v_new_sisa,
          status_lunas = v_new_status
      WHERE id = p_tunggakan_id;
    END IF;
  END IF;

  v_seq := nextval('public.kuitansi_seq');
  v_prefix := CASE WHEN p_metode_pembayaran = 'Virtual Account BSI' THEN 'VA-BSI' ELSE 'KWT' END;
  v_kuitansi := v_prefix || '-' || to_char(p_tanggal_bayar, 'YYYYMMDD') || '-' || v_seq::text;

  INSERT INTO public.data_pembayaran (
    nomor_kuitansi,
    santri_id,
    tunggakan_id,
    jenis_pembayaran,
    metode_pembayaran,
    nominal,
    tanggal_bayar,
    status_verifikasi,
    alasan_penolakan,
    dicatat_oleh
  )
  VALUES (
    v_kuitansi,
    p_santri_id,
    p_tunggakan_id,
    btrim(p_jenis_pembayaran),
    p_metode_pembayaran,
    p_nominal,
    p_tanggal_bayar,
    p_status_verifikasi,
    NULLIF(btrim(COALESCE(p_alasan_penolakan, '')), ''),
    v_admin_id
  )
  RETURNING * INTO v_inserted;

  SELECT nama_lengkap INTO v_petugas_nama
  FROM public.profiles
  WHERE id = v_admin_id;

  RETURN jsonb_build_object(
    'id', v_inserted.id,
    'nomor_kuitansi', v_inserted.nomor_kuitansi,
    'santri_id', v_inserted.santri_id,
    'tunggakan_id', v_inserted.tunggakan_id,
    'jenis_pembayaran', v_inserted.jenis_pembayaran,
    'metode_pembayaran', v_inserted.metode_pembayaran,
    'nominal', v_inserted.nominal::double precision,
    'tanggal_bayar', v_inserted.tanggal_bayar::text,
    'status_verifikasi', v_inserted.status_verifikasi,
    'alasan_penolakan', v_inserted.alasan_penolakan,
    'dicatat_oleh', v_inserted.dicatat_oleh::text,
    'nama_petugas', COALESCE(v_petugas_nama, 'Staf Administrasi'),
    'nomor_induk', v_santri.nomor_induk,
    'nama_santri', v_santri.nama_santri,
    'kelas', v_santri.kelas,
    'created_at', v_inserted.created_at
  );
END;
$$;

-- 4b. Catat Setoran / Penarikan Tabungan & Sinkronisasi Saldo Santri secara atomik
CREATE OR REPLACE FUNCTION public.record_tabungan_transaksi(
  p_santri_id bigint,
  p_jenis_transaksi text,
  p_nominal numeric,
  p_keterangan text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_santri public.santri%ROWTYPE;
  v_saldo_sebelumnya numeric(14,2);
  v_saldo_baru numeric(14,2);
  v_inserted public.data_tabungan%ROWTYPE;
  v_petugas_nama text;
BEGIN
  v_admin_id := auth.uid();
  IF v_admin_id IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Akses ditolak: hanya staf administrasi yang dapat mencatat mutasi tabungan.';
  END IF;

  IF p_jenis_transaksi NOT IN ('setoran', 'penarikan') THEN
    RAISE EXCEPTION 'Jenis transaksi tabungan tidak valid.';
  END IF;

  IF p_nominal IS NULL OR p_nominal <= 0 THEN
    RAISE EXCEPTION 'Nominal transaksi tabungan harus lebih dari Rp0.';
  END IF;

  SELECT * INTO v_santri
  FROM public.santri
  WHERE id = p_santri_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Santri tidak ditemukan.';
  END IF;

  SELECT COALESCE(
    SUM(CASE WHEN jenis_transaksi = 'setoran' THEN nominal ELSE -nominal END),
    0
  )
  INTO v_saldo_sebelumnya
  FROM public.data_tabungan
  WHERE santri_id = p_santri_id;

  IF p_jenis_transaksi = 'setoran' THEN
    v_saldo_baru := v_saldo_sebelumnya + p_nominal;
  ELSE
    IF p_nominal > v_saldo_sebelumnya THEN
      RAISE EXCEPTION 'Penarikan melebihi saldo saat ini (Rp%).', trim(to_char(v_saldo_sebelumnya, 'FM999G999G999G999'));
    END IF;
    v_saldo_baru := v_saldo_sebelumnya - p_nominal;
  END IF;

  INSERT INTO public.data_tabungan (
    santri_id,
    jenis_transaksi,
    nominal,
    saldo_sebelumnya,
    saldo_baru,
    tanggal_transaksi,
    keterangan,
    dicatat_oleh
  )
  VALUES (
    p_santri_id,
    p_jenis_transaksi,
    p_nominal,
    v_saldo_sebelumnya,
    v_saldo_baru,
    CURRENT_DATE,
    NULLIF(btrim(COALESCE(p_keterangan, '')), ''),
    v_admin_id
  )
  RETURNING * INTO v_inserted;

  UPDATE public.santri
  SET saldo_tabungan = v_saldo_baru
  WHERE id = p_santri_id;

  SELECT nama_lengkap INTO v_petugas_nama
  FROM public.profiles
  WHERE id = v_admin_id;

  RETURN jsonb_build_object(
    'saldo_baru', v_saldo_baru::double precision,
    'transaksi', jsonb_build_object(
      'id', v_inserted.id,
      'santri_id', v_inserted.santri_id,
      'jenis_transaksi', v_inserted.jenis_transaksi,
      'nominal', v_inserted.nominal::double precision,
      'saldo_sebelumnya', v_inserted.saldo_sebelumnya::double precision,
      'saldo_baru', v_inserted.saldo_baru::double precision,
      'tanggal_transaksi', v_inserted.tanggal_transaksi::text,
      'keterangan', v_inserted.keterangan,
      'dicatat_oleh', v_inserted.dicatat_oleh::text,
      'nama_petugas', COALESCE(v_petugas_nama, 'Staf Administrasi'),
      'nomor_induk', v_santri.nomor_induk,
      'nama_santri', v_santri.nama_santri,
      'kelas', v_santri.kelas
    )
  );
END;
$$;

-- 4c. Kirim Pengingat Tunggakan + Catat Log WhatsApp secara atomik
CREATE OR REPLACE FUNCTION public.kirim_pengingat_tunggakan(
  p_tunggakan_ids bigint[],
  p_tipe_pesan text DEFAULT 'informasi_bulanan'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_rec RECORD;
  v_digits text;
  v_valid boolean;
  v_terkirim int := 0;
  v_gagal int := 0;
  v_pesan text;
BEGIN
  v_admin_id := auth.uid();
  IF v_admin_id IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Akses ditolak: hanya staf administrasi yang dapat mengirim informasi tunggakan.';
  END IF;

  IF p_tipe_pesan NOT IN ('informasi_bulanan', 'pengingat_otomatis') THEN
    RAISE EXCEPTION 'Tipe pesan pengingat tidak valid.';
  END IF;

  FOR v_rec IN
    SELECT t.*, s.nama_santri, s.nama_wali, s.no_wa_wali
    FROM public.data_tunggakan t
    JOIN public.santri s ON s.id = t.santri_id
    WHERE t.id = ANY(p_tunggakan_ids)
      AND t.status_lunas <> 'lunas'
    FOR UPDATE OF t
  LOOP
    v_digits := regexp_replace(COALESCE(v_rec.no_wa_wali, ''), '\D', '', 'g');
    v_valid := (v_digits ~ '^08[0-9]{8,13}$') OR (v_digits ~ '^62[0-9]{9,13}$');

    v_pesan := format(
      'Assalamu''alaikum %s, informasi tagihan %s (%s) sisa Rp%s. Batas pembayaran: %s.',
      COALESCE(v_rec.nama_wali, 'Wali Santri'),
      v_rec.nama_santri,
      v_rec.jenis_tagihan,
      trim(to_char(v_rec.sisa_nominal, 'FM999G999G999G999')),
      to_char(v_rec.batas_pembayaran, 'YYYY-MM-DD')
    );

    INSERT INTO public.log_pengiriman_tunggakan (
      tunggakan_id,
      santri_id,
      no_wa_tujuan,
      tipe_pesan,
      isi_pesan,
      status_kirim,
      catatan_error,
      dikirim_pada
    )
    VALUES (
      v_rec.id,
      v_rec.santri_id,
      COALESCE(NULLIF(btrim(v_rec.no_wa_wali), ''), '-'),
      p_tipe_pesan,
      v_pesan,
      CASE WHEN v_valid THEN 'terkirim' ELSE 'gagal' END,
      CASE WHEN v_valid THEN NULL ELSE 'Nomor WhatsApp wali tidak valid atau belum lengkap' END,
      CURRENT_DATE
    );

    UPDATE public.data_tunggakan
    SET status_pengiriman = CASE WHEN v_valid THEN 'terkirim' ELSE 'gagal_kontak' END,
        terakhir_dikirim = CURRENT_DATE
    WHERE id = v_rec.id;

    IF v_valid THEN
      v_terkirim := v_terkirim + 1;
    ELSE
      v_gagal := v_gagal + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'terkirim', v_terkirim,
    'gagal', v_gagal,
    'total_diproses', v_terkirim + v_gagal
  );
END;
$$;

-- 5. Row Level Security (RLS)

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.santri ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.data_tunggakan ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.data_pembayaran ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.data_tabungan ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.log_pengiriman_tunggakan ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pengumuman ENABLE ROW LEVEL SECURITY;

-- Profiles RLS
DROP POLICY IF EXISTS profiles_select_policy ON public.profiles;
CREATE POLICY profiles_select_policy ON public.profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS profiles_update_policy ON public.profiles;
CREATE POLICY profiles_update_policy ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid() OR public.is_admin())
  WITH CHECK (id = auth.uid() OR public.is_admin());

-- Santri RLS
DROP POLICY IF EXISTS santri_select_policy ON public.santri;
CREATE POLICY santri_select_policy ON public.santri
  FOR SELECT TO authenticated
  USING (public.is_admin() OR wali_user_id = auth.uid());

DROP POLICY IF EXISTS santri_insert_policy ON public.santri;
CREATE POLICY santri_insert_policy ON public.santri
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS santri_update_policy ON public.santri;
CREATE POLICY santri_update_policy ON public.santri
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Data Tunggakan RLS
DROP POLICY IF EXISTS tunggakan_select_policy ON public.data_tunggakan;
CREATE POLICY tunggakan_select_policy ON public.data_tunggakan
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.santri s
      WHERE s.id = data_tunggakan.santri_id AND s.wali_user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS tunggakan_insert_policy ON public.data_tunggakan;
CREATE POLICY tunggakan_insert_policy ON public.data_tunggakan
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS tunggakan_update_policy ON public.data_tunggakan;
CREATE POLICY tunggakan_update_policy ON public.data_tunggakan
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Data Pembayaran RLS
DROP POLICY IF EXISTS pembayaran_select_policy ON public.data_pembayaran;
CREATE POLICY pembayaran_select_policy ON public.data_pembayaran
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.santri s
      WHERE s.id = data_pembayaran.santri_id AND s.wali_user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS pembayaran_insert_policy ON public.data_pembayaran;
CREATE POLICY pembayaran_insert_policy ON public.data_pembayaran
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

-- Data Tabungan RLS
DROP POLICY IF EXISTS tabungan_select_policy ON public.data_tabungan;
CREATE POLICY tabungan_select_policy ON public.data_tabungan
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.santri s
      WHERE s.id = data_tabungan.santri_id AND s.wali_user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS tabungan_insert_policy ON public.data_tabungan;
CREATE POLICY tabungan_insert_policy ON public.data_tabungan
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

-- Log Pengiriman Tunggakan RLS (hanya Admin)
DROP POLICY IF EXISTS log_pengiriman_select_policy ON public.log_pengiriman_tunggakan;
CREATE POLICY log_pengiriman_select_policy ON public.log_pengiriman_tunggakan
  FOR SELECT TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS log_pengiriman_insert_policy ON public.log_pengiriman_tunggakan;
CREATE POLICY log_pengiriman_insert_policy ON public.log_pengiriman_tunggakan
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

-- Pengumuman RLS (semua pengguna terautentikasi dapat membaca; hanya Admin mengelola)
DROP POLICY IF EXISTS pengumuman_select_policy ON public.pengumuman;
CREATE POLICY pengumuman_select_policy ON public.pengumuman
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS pengumuman_insert_policy ON public.pengumuman;
CREATE POLICY pengumuman_insert_policy ON public.pengumuman
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS pengumuman_update_policy ON public.pengumuman;
CREATE POLICY pengumuman_update_policy ON public.pengumuman
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS pengumuman_delete_policy ON public.pengumuman;
CREATE POLICY pengumuman_delete_policy ON public.pengumuman
  FOR DELETE TO authenticated
  USING (public.is_admin());

-- 6. Supabase Storage Bucket & Policies untuk Foto Profil (`avatars`)

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'avatars',
  'avatars',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

DROP POLICY IF EXISTS avatars_select_policy ON storage.objects;
CREATE POLICY avatars_select_policy ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (
      public.is_admin()
      OR (
        (storage.foldername(name))[1] = 'users'
        AND (storage.foldername(name))[2] = auth.uid()::text
      )
      OR (
        (storage.foldername(name))[1] = 'santri'
        AND EXISTS (
          SELECT 1 FROM public.santri s
          WHERE s.id::text = (storage.foldername(name))[2]
            AND s.wali_user_id = auth.uid()
        )
      )
    )
  );

DROP POLICY IF EXISTS avatars_insert_policy ON storage.objects;
CREATE POLICY avatars_insert_policy ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND (
      public.is_admin()
      OR (
        (storage.foldername(name))[1] = 'users'
        AND (storage.foldername(name))[2] = auth.uid()::text
      )
    )
  );

DROP POLICY IF EXISTS avatars_update_policy ON storage.objects;
CREATE POLICY avatars_update_policy ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (
      public.is_admin()
      OR (
        (storage.foldername(name))[1] = 'users'
        AND (storage.foldername(name))[2] = auth.uid()::text
      )
    )
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND (
      public.is_admin()
      OR (
        (storage.foldername(name))[1] = 'users'
        AND (storage.foldername(name))[2] = auth.uid()::text
      )
    )
  );

DROP POLICY IF EXISTS avatars_delete_policy ON storage.objects;
CREATE POLICY avatars_delete_policy ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (
      public.is_admin()
      OR (
        (storage.foldername(name))[1] = 'users'
        AND (storage.foldername(name))[2] = auth.uid()::text
      )
    )
  );
