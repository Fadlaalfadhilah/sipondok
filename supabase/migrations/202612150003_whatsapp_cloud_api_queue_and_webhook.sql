-- ============================================================================
-- RANIA / SIPONDOK — Integrasi WhatsApp Business Platform Cloud API (Meta)
-- Antrean Pengiriman, Idempotency, Status Webhook, & Pengaturan Template Non-Rahasia
-- AMAN UNTUK DATABASE BERJALAN: Tidak menghapus tabel/kolom atau data lama.
-- ============================================================================

-- 1. Perluas constraint status_pengiriman pada data_tunggakan untuk mendukung status 'antrean'
DO $$
DECLARE
  v_conname text;
BEGIN
  SELECT conname
  INTO v_conname
  FROM pg_constraint
  WHERE conrelid = 'public.data_tunggakan'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) LIKE '%status_pengiriman%';

  IF v_conname IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.data_tunggakan DROP CONSTRAINT %I', v_conname);
  END IF;

  ALTER TABLE public.data_tunggakan
    ADD CONSTRAINT data_tunggakan_status_pengiriman_check
    CHECK (status_pengiriman IN ('belum_dikirim', 'antrean', 'terkirim', 'gagal_kontak'));
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 2. Perluas log_pengiriman_tunggakan secara aman (tanpa menghapus data log sebelumnya)
DO $$
DECLARE
  v_conname text;
BEGIN
  SELECT conname
  INTO v_conname
  FROM pg_constraint
  WHERE conrelid = 'public.log_pengiriman_tunggakan'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) LIKE '%status_kirim%';

  IF v_conname IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.log_pengiriman_tunggakan DROP CONSTRAINT %I', v_conname);
  END IF;

  ALTER TABLE public.log_pengiriman_tunggakan
    ADD CONSTRAINT log_pengiriman_tunggakan_status_kirim_check
    CHECK (status_kirim IN ('antrean', 'terkirim', 'gagal'));
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE public.log_pengiriman_tunggakan
  ADD COLUMN IF NOT EXISTS meta_message_id text,
  ADD COLUMN IF NOT EXISTS delivery_status text NOT NULL DEFAULT 'legacy',
  ADD COLUMN IF NOT EXISTS template_name text,
  ADD COLUMN IF NOT EXISTS template_language text,
  ADD COLUMN IF NOT EXISTS template_params jsonb,
  ADD COLUMN IF NOT EXISTS idempotency_key text,
  ADD COLUMN IF NOT EXISTS batch_id text,
  ADD COLUMN IF NOT EXISTS provider text NOT NULL DEFAULT 'meta_cloud_api',
  ADD COLUMN IF NOT EXISTS sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS delivered_at timestamptz,
  ADD COLUMN IF NOT EXISTS read_at timestamptz,
  ADD COLUMN IF NOT EXISTS failed_at timestamptz,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

DO $$
DECLARE
  v_conname text;
BEGIN
  SELECT conname
  INTO v_conname
  FROM pg_constraint
  WHERE conrelid = 'public.log_pengiriman_tunggakan'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) LIKE '%delivery_status%';

  IF v_conname IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.log_pengiriman_tunggakan DROP CONSTRAINT %I', v_conname);
  END IF;

  ALTER TABLE public.log_pengiriman_tunggakan
    ADD CONSTRAINT log_pengiriman_tunggakan_delivery_status_check
    CHECK (delivery_status IN ('queued', 'sent', 'delivered', 'read', 'failed', 'legacy'));
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- Backfill aman untuk data lama yang gagal sebelum integrasi Cloud API
UPDATE public.log_pengiriman_tunggakan
SET delivery_status = 'failed'
WHERE status_kirim = 'gagal'
  AND delivery_status = 'legacy';

CREATE UNIQUE INDEX IF NOT EXISTS uq_log_wa_meta_message_id
  ON public.log_pengiriman_tunggakan (meta_message_id)
  WHERE meta_message_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_log_wa_idempotency_key
  ON public.log_pengiriman_tunggakan (idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_log_wa_delivery_status
  ON public.log_pengiriman_tunggakan (delivery_status, id DESC);

DROP TRIGGER IF EXISTS trg_log_wa_updated_at ON public.log_pengiriman_tunggakan;
CREATE TRIGGER trg_log_wa_updated_at
  BEFORE UPDATE ON public.log_pengiriman_tunggakan
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Tabel konfigurasi template & kepatuhan WhatsApp (hanya konfigurasi non-rahasia; Access Token tetap di Server Secrets)
CREATE TABLE IF NOT EXISTS public.pengaturan_whatsapp (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  template_name text NOT NULL DEFAULT 'pengingat_tagihan_santri' CHECK (char_length(btrim(template_name)) BETWEEN 2 AND 128),
  template_language text NOT NULL DEFAULT 'id' CHECK (char_length(btrim(template_language)) BETWEEN 2 AND 16),
  catatan_kepatuhan text NOT NULL DEFAULT 'Pengiriman hanya ditujukan kepada Wali Santri yang telah menyetujui penerimaan informasi administrasi resmi pesantren melalui WhatsApp.',
  batch_size int NOT NULL DEFAULT 10 CHECK (batch_size BETWEEN 1 AND 25),
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.pengaturan_whatsapp (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

DROP TRIGGER IF EXISTS trg_pengaturan_whatsapp_updated_at ON public.pengaturan_whatsapp;
CREATE TRIGGER trg_pengaturan_whatsapp_updated_at
  BEFORE UPDATE ON public.pengaturan_whatsapp
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.pengaturan_whatsapp ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pengaturan_whatsapp_admin_select ON public.pengaturan_whatsapp;
CREATE POLICY pengaturan_whatsapp_admin_select ON public.pengaturan_whatsapp
  FOR SELECT TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS pengaturan_whatsapp_admin_update ON public.pengaturan_whatsapp;
CREATE POLICY pengaturan_whatsapp_admin_update ON public.pengaturan_whatsapp
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 4. Aktifkan Realtime agar status sent/delivered/read/failed dari Webhook Meta terpantau langsung
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.log_pengiriman_tunggakan;
    EXCEPTION
      WHEN duplicate_object THEN NULL;
      WHEN undefined_table THEN NULL;
    END;
  END IF;
END $$;
