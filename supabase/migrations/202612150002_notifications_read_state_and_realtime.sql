-- ============================================================================
-- RANIA / SIPONDOK — Sistem Notifikasi Real-Time & Status Dibaca Per Pengguna
-- Jalankan di Supabase SQL Editor (aman untuk database yang sudah berjalan).
-- ============================================================================

-- 1. Tabel status notifikasi sudah dibaca per user (cross-device & persisten)
CREATE TABLE IF NOT EXISTS public.notifikasi_dibaca (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  notification_id text NOT NULL CHECK (char_length(btrim(notification_id)) BETWEEN 1 AND 128),
  read_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_notifikasi_dibaca_user_notif UNIQUE (user_id, notification_id)
);

CREATE INDEX IF NOT EXISTS idx_notifikasi_dibaca_user_read_at
  ON public.notifikasi_dibaca (user_id, read_at DESC);

ALTER TABLE public.notifikasi_dibaca ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS notifikasi_dibaca_select_own ON public.notifikasi_dibaca;
CREATE POLICY notifikasi_dibaca_select_own ON public.notifikasi_dibaca
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS notifikasi_dibaca_insert_own ON public.notifikasi_dibaca;
CREATE POLICY notifikasi_dibaca_insert_own ON public.notifikasi_dibaca
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS notifikasi_dibaca_delete_own ON public.notifikasi_dibaca;
CREATE POLICY notifikasi_dibaca_delete_own ON public.notifikasi_dibaca
  FOR DELETE TO authenticated
  USING (user_id = auth.uid());

-- 2. Aktifkan Supabase Realtime pada tabel sumber notifikasi agar pembaruan muncul tanpa reload
DO $$
DECLARE
  tbl text;
  target_tables text[] := ARRAY[
    'pengumuman',
    'data_tunggakan',
    'data_pembayaran',
    'data_tabungan',
    'pengajuan_wali_santri',
    'profiles',
    'santri',
    'notifikasi_dibaca'
  ];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH tbl IN ARRAY target_tables LOOP
      BEGIN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
      EXCEPTION
        WHEN duplicate_object THEN NULL;
        WHEN undefined_table THEN NULL;
      END;
    END LOOP;
  END IF;
END $$;
