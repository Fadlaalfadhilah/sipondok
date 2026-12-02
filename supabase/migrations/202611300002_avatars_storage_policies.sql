-- ============================================================================
-- SIPONDOK — Bucket Privat 'avatars' & Kebijakan Keamanan Storage (RLS)
-- Jalankan di SQL Editor Supabase bila bucket 'avatars' dibuat manual via UI.
-- ============================================================================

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

-- 1. SELECT: Admin dapat mengakses seluruh foto; user dapat mengakses fotonya
--    sendiri (users/<uid>/...); wali santri dapat mengakses foto anak yang
--    terhubung ke akunnya (santri/<santri_id>/...).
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
          SELECT 1
          FROM public.santri s
          WHERE s.id::text = (storage.foldername(name))[2]
            AND s.wali_user_id = auth.uid()
        )
      )
    )
  );

-- 2. INSERT: Admin boleh mengunggah ke folder mana saja di 'avatars';
--    user non-admin hanya boleh mengunggah foto profil miliknya sendiri.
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

-- 3. UPDATE: Hanya Admin atau pemilik folder users/<auth.uid()>.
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

-- 4. DELETE: Hanya Admin atau pemilik folder users/<auth.uid()>.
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
