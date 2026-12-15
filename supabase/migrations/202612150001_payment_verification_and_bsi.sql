-- ============================================================================
-- RANIA / SIPONDOK — Revisi Sistem Pembayaran, Bukti Transfer, & Rekening BSI
-- Jalankan di Supabase SQL Editor (aman untuk database yang sudah terisi data).
-- Tidak membuat tabel duplikat untuk pembayaran/tunggakan dan tidak menghapus data lama.
-- ============================================================================

-- 1. Perbarui constraint & tambah kolom bukti transfer pada public.data_pembayaran
DO $$
DECLARE
  c record;
BEGIN
  FOR c IN
    SELECT conname, pg_get_constraintdef(oid) AS def
    FROM pg_constraint
    WHERE conrelid = 'public.data_pembayaran'::regclass
      AND contype = 'c'
  LOOP
    IF c.def ILIKE '%metode_pembayaran%' OR c.def ILIKE '%status_verifikasi%' THEN
      EXECUTE format('ALTER TABLE public.data_pembayaran DROP CONSTRAINT %I', c.conname);
    END IF;
  END LOOP;
END $$;

ALTER TABLE public.data_pembayaran
  ADD CONSTRAINT data_pembayaran_metode_pembayaran_check
  CHECK (metode_pembayaran IN ('Tunai', 'Transfer BSI', 'Virtual Account BSI'));

ALTER TABLE public.data_pembayaran
  ADD CONSTRAINT data_pembayaran_status_verifikasi_check
  CHECK (status_verifikasi IN ('menunggu_verifikasi', 'sah', 'ditolak'));

ALTER TABLE public.data_pembayaran
  ADD COLUMN IF NOT EXISTS bukti_transfer text,
  ADD COLUMN IF NOT EXISTS catatan_wali text,
  ADD COLUMN IF NOT EXISTS diverifikasi_oleh uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS diverifikasi_pada timestamptz;

CREATE INDEX IF NOT EXISTS idx_pembayaran_status_pending
  ON public.data_pembayaran (status_verifikasi, created_at DESC)
  WHERE status_verifikasi = 'menunggu_verifikasi';

-- 2. Tabel konfigurasi rekening BSI yang dikelola Admin (singleton)
CREATE TABLE IF NOT EXISTS public.pengaturan_rekening_pondok (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  nama_bank text NOT NULL DEFAULT 'Bank Syariah Indonesia (BSI)',
  nomor_rekening text NOT NULL DEFAULT '7123456789',
  atas_nama text NOT NULL DEFAULT 'Pondok Pesantren Ulumul Qur''an Putra',
  keterangan text NOT NULL DEFAULT 'Cantumkan Nama Santri & NIS pada berita transfer, lalu unggah bukti transfer di menu Tagihan & Bayar.',
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_pengaturan_rekening_pondok_updated_at ON public.pengaturan_rekening_pondok;
CREATE TRIGGER trg_pengaturan_rekening_pondok_updated_at
  BEFORE UPDATE ON public.pengaturan_rekening_pondok
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.pengaturan_rekening_pondok (
  id,
  nama_bank,
  nomor_rekening,
  atas_nama,
  keterangan
)
VALUES (
  1,
  'Bank Syariah Indonesia (BSI)',
  '7123456789',
  'Pondok Pesantren Ulumul Qur''an Putra',
  'Cantumkan Nama Santri & NIS pada berita transfer, lalu unggah bukti transfer melalui portal Wali Santri.'
)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.pengaturan_rekening_pondok ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pengaturan_rekening_select_policy ON public.pengaturan_rekening_pondok;
CREATE POLICY pengaturan_rekening_select_policy ON public.pengaturan_rekening_pondok
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS pengaturan_rekening_insert_policy ON public.pengaturan_rekening_pondok;
CREATE POLICY pengaturan_rekening_insert_policy ON public.pengaturan_rekening_pondok
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS pengaturan_rekening_update_policy ON public.pengaturan_rekening_pondok;
CREATE POLICY pengaturan_rekening_update_policy ON public.pengaturan_rekening_pondok
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3. Bucket privat Supabase Storage untuk bukti transfer (`bukti-transfer`)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'bukti-transfer',
  'bukti-transfer',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

DROP POLICY IF EXISTS bukti_transfer_select_policy ON storage.objects;
CREATE POLICY bukti_transfer_select_policy ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'bukti-transfer'
    AND (
      public.is_admin()
      OR (
        (storage.foldername(name))[1] = 'wali'
        AND (storage.foldername(name))[2] = auth.uid()::text
      )
    )
  );

DROP POLICY IF EXISTS bukti_transfer_insert_policy ON storage.objects;
CREATE POLICY bukti_transfer_insert_policy ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'bukti-transfer'
    AND (
      public.is_admin()
      OR (
        (storage.foldername(name))[1] = 'wali'
        AND (storage.foldername(name))[2] = auth.uid()::text
      )
    )
  );

DROP POLICY IF EXISTS bukti_transfer_delete_policy ON storage.objects;
CREATE POLICY bukti_transfer_delete_policy ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'bukti-transfer'
    AND public.is_admin()
  );

-- 4. Perbarui RPC Admin `record_pembayaran` agar mendukung 'Transfer BSI'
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

  IF p_metode_pembayaran NOT IN ('Tunai', 'Transfer BSI', 'Virtual Account BSI') THEN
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
      IF v_tunggakan.sisa_nominal <= 0 OR v_tunggakan.status_lunas = 'lunas' THEN
        RAISE EXCEPTION 'Tagihan ini sudah lunas (sisa tagihan Rp0).';
      END IF;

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
  v_prefix := CASE
    WHEN p_metode_pembayaran = 'Virtual Account BSI' THEN 'VA-BSI'
    WHEN p_metode_pembayaran = 'Transfer BSI' THEN 'TRF-BSI'
    ELSE 'KWT'
  END;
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
    dicatat_oleh,
    diverifikasi_oleh,
    diverifikasi_pada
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
    v_admin_id,
    v_admin_id,
    now()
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
    'bukti_transfer', v_inserted.bukti_transfer,
    'catatan_wali', v_inserted.catatan_wali,
    'dicatat_oleh', v_inserted.dicatat_oleh::text,
    'diverifikasi_oleh', v_inserted.diverifikasi_oleh::text,
    'diverifikasi_pada', v_inserted.diverifikasi_pada,
    'nama_petugas', COALESCE(v_petugas_nama, 'Staf Administrasi'),
    'nomor_induk', v_santri.nomor_induk,
    'nama_santri', v_santri.nama_santri,
    'kelas', v_santri.kelas,
    'created_at', v_inserted.created_at
  );
END;
$$;

-- 5. RPC Pengajuan Pembayaran Wali Santri (status wajib 'menunggu_verifikasi', tidak memotong sisa tagihan)
CREATE OR REPLACE FUNCTION public.submit_wali_pembayaran(
  p_wali_user_id uuid,
  p_santri_id bigint,
  p_tunggakan_id bigint,
  p_metode_pembayaran text,
  p_nominal numeric,
  p_tanggal_bayar date DEFAULT CURRENT_DATE,
  p_bukti_transfer text DEFAULT NULL,
  p_catatan_wali text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id uuid;
  v_santri public.santri%ROWTYPE;
  v_tunggakan public.data_tunggakan%ROWTYPE;
  v_pending_sum numeric(14,2);
  v_seq bigint;
  v_prefix text;
  v_kuitansi text;
  v_inserted public.data_pembayaran%ROWTYPE;
  v_wali_nama text;
BEGIN
  v_caller_id := COALESCE(auth.uid(), p_wali_user_id);
  IF v_caller_id IS NULL OR (auth.uid() IS NOT NULL AND p_wali_user_id IS NOT NULL AND auth.uid() <> p_wali_user_id) THEN
    RAISE EXCEPTION 'Akses ditolak: identitas Wali Santri tidak valid.';
  END IF;

  IF p_tunggakan_id IS NULL THEN
    RAISE EXCEPTION 'Tagihan yang akan dibayar wajib dipilih.';
  END IF;

  IF p_nominal IS NULL OR p_nominal <= 0 THEN
    RAISE EXCEPTION 'Nominal pembayaran harus lebih dari Rp0.';
  END IF;

  IF p_metode_pembayaran NOT IN ('Tunai', 'Transfer BSI') THEN
    RAISE EXCEPTION 'Metode pembayaran Wali hanya mendukung Tunai atau Transfer BSI.';
  END IF;

  IF p_metode_pembayaran = 'Transfer BSI' AND NULLIF(btrim(COALESCE(p_bukti_transfer, '')), '') IS NULL THEN
    RAISE EXCEPTION 'Bukti transfer wajib diunggah untuk pembayaran melalui Transfer BSI.';
  END IF;

  SELECT * INTO v_santri
  FROM public.santri
  WHERE id = p_santri_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Data santri tidak ditemukan.';
  END IF;

  IF v_santri.wali_user_id IS DISTINCT FROM v_caller_id THEN
    RAISE EXCEPTION 'Akses ditolak: santri ini tidak terhubung dengan akun Wali Santri Anda.';
  END IF;

  SELECT * INTO v_tunggakan
  FROM public.data_tunggakan
  WHERE id = p_tunggakan_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Data tagihan tunggakan tidak ditemukan.';
  END IF;

  IF v_tunggakan.santri_id <> p_santri_id THEN
    RAISE EXCEPTION 'Tagihan tidak sesuai dengan santri yang dipilih.';
  END IF;

  IF v_tunggakan.status_lunas = 'lunas' OR v_tunggakan.sisa_nominal <= 0 THEN
    RAISE EXCEPTION 'Tagihan ini sudah berstatus Lunas.';
  END IF;

  IF p_nominal > v_tunggakan.sisa_nominal THEN
    RAISE EXCEPTION 'Nominal pembayaran (Rp%) melebihi sisa tagihan (Rp%).',
      trim(to_char(p_nominal, 'FM999G999G999G999')),
      trim(to_char(v_tunggakan.sisa_nominal, 'FM999G999G999G999'));
  END IF;

  SELECT COALESCE(SUM(nominal), 0) INTO v_pending_sum
  FROM public.data_pembayaran
  WHERE tunggakan_id = p_tunggakan_id
    AND status_verifikasi = 'menunggu_verifikasi';

  IF (v_pending_sum + p_nominal) > v_tunggakan.sisa_nominal THEN
    RAISE EXCEPTION 'Total pengajuan menunggu verifikasi (Rp%) + nominal baru melebihi sisa tagihan (Rp%).',
      trim(to_char(v_pending_sum, 'FM999G999G999G999')),
      trim(to_char(v_tunggakan.sisa_nominal, 'FM999G999G999G999'));
  END IF;

  v_seq := nextval('public.kuitansi_seq');
  v_prefix := CASE WHEN p_metode_pembayaran = 'Transfer BSI' THEN 'TRF-BSI' ELSE 'KWT' END;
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
    bukti_transfer,
    catatan_wali,
    dicatat_oleh
  )
  VALUES (
    v_kuitansi,
    p_santri_id,
    p_tunggakan_id,
    v_tunggakan.jenis_tagihan,
    p_metode_pembayaran,
    p_nominal,
    p_tanggal_bayar,
    'menunggu_verifikasi',
    NULLIF(btrim(COALESCE(p_bukti_transfer, '')), ''),
    NULLIF(btrim(COALESCE(p_catatan_wali, '')), ''),
    v_caller_id
  )
  RETURNING * INTO v_inserted;

  SELECT nama_lengkap INTO v_wali_nama
  FROM public.profiles
  WHERE id = v_caller_id;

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
    'bukti_transfer', v_inserted.bukti_transfer,
    'catatan_wali', v_inserted.catatan_wali,
    'dicatat_oleh', v_inserted.dicatat_oleh::text,
    'nama_petugas', COALESCE(v_wali_nama, 'Wali Santri'),
    'nomor_induk', v_santri.nomor_induk,
    'nama_santri', v_santri.nama_santri,
    'kelas', v_santri.kelas,
    'created_at', v_inserted.created_at
  );
END;
$$;

-- 6. RPC Verifikasi Pembayaran oleh Admin (Setujui -> 'sah' & potong sisa tagihan; Tolak -> 'ditolak')
CREATE OR REPLACE FUNCTION public.verify_pembayaran(
  p_pembayaran_id bigint,
  p_decision text,
  p_alasan_penolakan text DEFAULT NULL,
  p_admin_user_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_pay public.data_pembayaran%ROWTYPE;
  v_santri public.santri%ROWTYPE;
  v_tunggakan public.data_tunggakan%ROWTYPE;
  v_new_sisa numeric(14,2);
  v_new_status text;
  v_reason text;
  v_updated public.data_pembayaran%ROWTYPE;
  v_admin_nama text;
BEGIN
  v_admin_id := COALESCE(auth.uid(), p_admin_user_id);
  IF v_admin_id IS NULL OR (auth.uid() IS NOT NULL AND p_admin_user_id IS NOT NULL AND auth.uid() <> p_admin_user_id) THEN
    RAISE EXCEPTION 'Akses ditolak: sesi Admin tidak ditemukan atau tidak sesuai.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = v_admin_id AND role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Akses ditolak: hanya Admin Pondok yang dapat memverifikasi pembayaran.';
  END IF;

  IF p_decision NOT IN ('sah', 'ditolak') THEN
    RAISE EXCEPTION 'Keputusan verifikasi tidak valid (harus sah atau ditolak).';
  END IF;

  SELECT * INTO v_pay
  FROM public.data_pembayaran
  WHERE id = p_pembayaran_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Data pembayaran tidak ditemukan.';
  END IF;

  IF v_pay.status_verifikasi <> 'menunggu_verifikasi' THEN
    RAISE EXCEPTION 'Pembayaran ini sudah diverifikasi sebelumnya (status: %).', v_pay.status_verifikasi;
  END IF;

  SELECT * INTO v_santri
  FROM public.santri
  WHERE id = v_pay.santri_id;

  IF p_decision = 'ditolak' THEN
    v_reason := NULLIF(btrim(COALESCE(p_alasan_penolakan, '')), '');
    IF v_reason IS NULL OR char_length(v_reason) < 3 THEN
      RAISE EXCEPTION 'Alasan penolakan wajib diisi minimal 3 karakter.';
    END IF;

    UPDATE public.data_pembayaran
    SET status_verifikasi = 'ditolak',
        alasan_penolakan = v_reason,
        diverifikasi_oleh = v_admin_id,
        diverifikasi_pada = now()
    WHERE id = p_pembayaran_id
    RETURNING * INTO v_updated;
  ELSE
    IF v_pay.tunggakan_id IS NOT NULL THEN
      SELECT * INTO v_tunggakan
      FROM public.data_tunggakan
      WHERE id = v_pay.tunggakan_id
      FOR UPDATE;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Tagihan tunggakan terkait tidak ditemukan.';
      END IF;

      IF v_tunggakan.status_lunas = 'lunas' OR v_tunggakan.sisa_nominal <= 0 THEN
        RAISE EXCEPTION 'Tagihan terkait sudah lunas sehingga pembayaran tidak dapat disahkan lagi.';
      END IF;

      IF v_pay.nominal > v_tunggakan.sisa_nominal THEN
        RAISE EXCEPTION 'Nominal pembayaran (Rp%) melebihi sisa tagihan saat ini (Rp%).',
          trim(to_char(v_pay.nominal, 'FM999G999G999G999')),
          trim(to_char(v_tunggakan.sisa_nominal, 'FM999G999G999G999'));
      END IF;

      v_new_sisa := GREATEST(0, v_tunggakan.sisa_nominal - v_pay.nominal);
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
      WHERE id = v_tunggakan.id;
    END IF;

    UPDATE public.data_pembayaran
    SET status_verifikasi = 'sah',
        alasan_penolakan = NULL,
        diverifikasi_oleh = v_admin_id,
        diverifikasi_pada = now()
    WHERE id = p_pembayaran_id
    RETURNING * INTO v_updated;
  END IF;

  SELECT nama_lengkap INTO v_admin_nama
  FROM public.profiles
  WHERE id = v_admin_id;

  RETURN jsonb_build_object(
    'id', v_updated.id,
    'nomor_kuitansi', v_updated.nomor_kuitansi,
    'santri_id', v_updated.santri_id,
    'tunggakan_id', v_updated.tunggakan_id,
    'jenis_pembayaran', v_updated.jenis_pembayaran,
    'metode_pembayaran', v_updated.metode_pembayaran,
    'nominal', v_updated.nominal::double precision,
    'tanggal_bayar', v_updated.tanggal_bayar::text,
    'status_verifikasi', v_updated.status_verifikasi,
    'alasan_penolakan', v_updated.alasan_penolakan,
    'bukti_transfer', v_updated.bukti_transfer,
    'catatan_wali', v_updated.catatan_wali,
    'dicatat_oleh', v_updated.dicatat_oleh::text,
    'diverifikasi_oleh', v_updated.diverifikasi_oleh::text,
    'diverifikasi_pada', v_updated.diverifikasi_pada,
    'nama_petugas', COALESCE(v_admin_nama, 'Staf Administrasi'),
    'nomor_induk', COALESCE(v_santri.nomor_induk, '-'),
    'nama_santri', COALESCE(v_santri.nama_santri, '-'),
    'kelas', COALESCE(v_santri.kelas, '-'),
    'created_at', v_updated.created_at
  );
END;
$$;
