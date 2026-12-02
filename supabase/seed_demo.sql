-- ============================================================================
-- SIPONDOK — SQL Seed DATA DEMO (Idempoten & Transaksional)
-- ============================================================================
-- Ketentuan:
--   - Tidak membuat tabel baru / tidak mengubah schema.
--   - Tidak membuat akun Auth wali dan tidak menyentuh/mengubah tabel profiles.
--   - Mengambil UUID admin aktif yang sudah ada untuk kolom dicatat_oleh / created_by.
--   - Seluruh baris simulasi diberi penanda "DATA DEMO".
--   - Aman dijalankan ulang (tidak menimbulkan duplikasi data).
-- ============================================================================

BEGIN;

DO $$
DECLARE
  v_admin_id uuid;

  v_s1_id bigint;
  v_s2_id bigint;
  v_s3_id bigint;
  v_s4_id bigint;
  v_s5_id bigint;

  v_t1_id bigint;
  v_t2_id bigint;
  v_t3_id bigint;
  v_t4_id bigint;
  v_t5_id bigint;
BEGIN
  -- 1. Ambil UUID Admin aktif dari public.profiles (tanpa mengubah data profiles)
  SELECT id INTO v_admin_id
  FROM public.profiles
  WHERE role = 'admin'
  ORDER BY created_at ASC
  LIMIT 1;

  IF v_admin_id IS NULL THEN
    RAISE EXCEPTION 'Belum ada akun admin di tabel public.profiles. Pastikan Admin sudah login terlebih dahulu.';
  END IF;

  -- 2. Tabel santri (5 data demo, wali_user_id NULL, idempoten via nomor_induk)
  INSERT INTO public.santri (
    nomor_induk, nama_santri, kelas, nama_wali, no_wa_wali,
    wali_user_id, saldo_tabungan, status_aktif, foto_santri
  )
  VALUES
    ('20261001', 'Ahmad Zaki Al-Faruq [DATA DEMO]', 'VII A Putra', 'Bpk. Hendra Wijaya (DATA DEMO)', '081234561001', NULL, 0, 'aktif', NULL),
    ('20261002', 'Muhammad Yusuf Hakim [DATA DEMO]', 'VII B Putra', 'Ibu Siti Aminah (DATA DEMO)', '081234561002', NULL, 0, 'aktif', NULL),
    ('20261003', 'Abdurrahman Faiz [DATA DEMO]', 'VIII A Putra', 'Bpk. Ridwan Kamiluddin (DATA DEMO)', '081234561003', NULL, 0, 'aktif', NULL),
    ('20261004', 'Luqmanul Hakim [DATA DEMO]', 'VIII B Putra', 'Bpk. Ahmad Fauzan (DATA DEMO)', '081234561004', NULL, 0, 'aktif', NULL),
    ('20261005', 'Salman Al-Farisi [DATA DEMO]', 'IX A Putra', 'Ibu Nurhayati (DATA DEMO)', '081234561005', NULL, 0, 'aktif', NULL)
  ON CONFLICT (nomor_induk) DO NOTHING;

  SELECT id INTO v_s1_id FROM public.santri WHERE nomor_induk = '20261001';
  SELECT id INTO v_s2_id FROM public.santri WHERE nomor_induk = '20261002';
  SELECT id INTO v_s3_id FROM public.santri WHERE nomor_induk = '20261003';
  SELECT id INTO v_s4_id FROM public.santri WHERE nomor_induk = '20261004';
  SELECT id INTO v_s5_id FROM public.santri WHERE nomor_induk = '20261005';

  -- 3. Tabel data_tunggakan (konsisten dengan pembayaran di bawah)
  INSERT INTO public.data_tunggakan (
    santri_id, jenis_tagihan, keterangan, nominal_tagihan, sisa_nominal,
    batas_pembayaran, status_lunas, status_pengiriman, terakhir_dikirim
  )
  SELECT v_s1_id, 'Pembayaran 4 Bulanan', 'DATA DEMO: Syahriah 4 Bulanan Periode I 2026', 1200000.00, 0.00, CURRENT_DATE - 15, 'lunas', 'terkirim', CURRENT_DATE - 10
  WHERE NOT EXISTS (
    SELECT 1 FROM public.data_tunggakan WHERE santri_id = v_s1_id AND keterangan = 'DATA DEMO: Syahriah 4 Bulanan Periode I 2026'
  );

  INSERT INTO public.data_tunggakan (
    santri_id, jenis_tagihan, keterangan, nominal_tagihan, sisa_nominal,
    batas_pembayaran, status_lunas, status_pengiriman, terakhir_dikirim
  )
  SELECT v_s2_id, 'Pembayaran 4 Bulanan', 'DATA DEMO: Syahriah 4 Bulanan Periode I 2026', 1200000.00, 500000.00, CURRENT_DATE + 7, 'sebagian', 'terkirim', CURRENT_DATE - 3
  WHERE NOT EXISTS (
    SELECT 1 FROM public.data_tunggakan WHERE santri_id = v_s2_id AND keterangan = 'DATA DEMO: Syahriah 4 Bulanan Periode I 2026'
  );

  INSERT INTO public.data_tunggakan (
    santri_id, jenis_tagihan, keterangan, nominal_tagihan, sisa_nominal,
    batas_pembayaran, status_lunas, status_pengiriman, terakhir_dikirim
  )
  SELECT v_s3_id, 'Daftar Ulang Tahunan', 'DATA DEMO: Daftar Ulang Tahun Ajaran 2026/2027', 1500000.00, 1500000.00, CURRENT_DATE - 5, 'belum_lunas', 'terkirim', CURRENT_DATE - 2
  WHERE NOT EXISTS (
    SELECT 1 FROM public.data_tunggakan WHERE santri_id = v_s3_id AND keterangan = 'DATA DEMO: Daftar Ulang Tahun Ajaran 2026/2027'
  );

  INSERT INTO public.data_tunggakan (
    santri_id, jenis_tagihan, keterangan, nominal_tagihan, sisa_nominal,
    batas_pembayaran, status_lunas, status_pengiriman, terakhir_dikirim
  )
  SELECT v_s4_id, 'Kegiatan Panggung', 'DATA DEMO: Panggung Gembira & Haflah Akhirussanah', 450000.00, 450000.00, CURRENT_DATE + 14, 'belum_lunas', 'belum_dikirim', NULL
  WHERE NOT EXISTS (
    SELECT 1 FROM public.data_tunggakan WHERE santri_id = v_s4_id AND keterangan = 'DATA DEMO: Panggung Gembira & Haflah Akhirussanah'
  );

  INSERT INTO public.data_tunggakan (
    santri_id, jenis_tagihan, keterangan, nominal_tagihan, sisa_nominal,
    batas_pembayaran, status_lunas, status_pengiriman, terakhir_dikirim
  )
  SELECT v_s5_id, 'Ujian', 'DATA DEMO: Ujian Semester & Tahfidz Al-Qur''an', 350000.00, 0.00, CURRENT_DATE - 8, 'lunas', 'terkirim', CURRENT_DATE - 6
  WHERE NOT EXISTS (
    SELECT 1 FROM public.data_tunggakan WHERE santri_id = v_s5_id AND keterangan = 'DATA DEMO: Ujian Semester & Tahfidz Al-Qur''an'
  );

  SELECT id INTO v_t1_id FROM public.data_tunggakan WHERE santri_id = v_s1_id AND keterangan = 'DATA DEMO: Syahriah 4 Bulanan Periode I 2026' LIMIT 1;
  SELECT id INTO v_t2_id FROM public.data_tunggakan WHERE santri_id = v_s2_id AND keterangan = 'DATA DEMO: Syahriah 4 Bulanan Periode I 2026' LIMIT 1;
  SELECT id INTO v_t3_id FROM public.data_tunggakan WHERE santri_id = v_s3_id AND keterangan = 'DATA DEMO: Daftar Ulang Tahun Ajaran 2026/2027' LIMIT 1;
  SELECT id INTO v_t4_id FROM public.data_tunggakan WHERE santri_id = v_s4_id AND keterangan = 'DATA DEMO: Panggung Gembira & Haflah Akhirussanah' LIMIT 1;
  SELECT id INTO v_t5_id FROM public.data_tunggakan WHERE santri_id = v_s5_id AND keterangan = 'DATA DEMO: Ujian Semester & Tahfidz Al-Qur''an' LIMIT 1;

  -- 4. Tabel data_pembayaran (terhubung ke santri_id, tunggakan_id, dicatat_oleh; idempoten via nomor_kuitansi)
  INSERT INTO public.data_pembayaran (
    nomor_kuitansi, santri_id, tunggakan_id, jenis_pembayaran,
    metode_pembayaran, nominal, tanggal_bayar, status_verifikasi, alasan_penolakan, dicatat_oleh
  )
  VALUES
    ('KWT-DEMO-20261001-01', v_s1_id, v_t1_id, 'DATA DEMO: Pembayaran 4 Bulanan (Lunas)', 'Tunai', 1200000.00, CURRENT_DATE - 9, 'sah', NULL, v_admin_id),
    ('VA-BSI-DEMO-20261002-01', v_s2_id, v_t2_id, 'DATA DEMO: Pembayaran 4 Bulanan (Cicilan 1)', 'Virtual Account BSI', 700000.00, CURRENT_DATE - 2, 'sah', NULL, v_admin_id),
    ('KWT-DEMO-20261003-REJ', v_s3_id, v_t3_id, 'DATA DEMO: Daftar Ulang Tahunan', 'Virtual Account BSI', 500000.00, CURRENT_DATE - 1, 'ditolak', 'DATA DEMO: Bukti transfer belum terbaca jelas', v_admin_id),
    ('VA-BSI-DEMO-20261005-01', v_s5_id, v_t5_id, 'DATA DEMO: Ujian Semester & Tahfidz (Lunas)', 'Virtual Account BSI', 350000.00, CURRENT_DATE - 5, 'sah', NULL, v_admin_id)
  ON CONFLICT (nomor_kuitansi) DO NOTHING;

  -- 5. Tabel data_tabungan (mutasi setoran & penarikan dengan saldo_sebelumnya dan saldo_baru akurat)
  INSERT INTO public.data_tabungan (santri_id, jenis_transaksi, nominal, saldo_sebelumnya, saldo_baru, tanggal_transaksi, keterangan, dicatat_oleh)
  SELECT v_s1_id, 'setoran', 500000.00, 0.00, 500000.00, CURRENT_DATE - 14, 'DATA DEMO: Setoran awal tabungan santri [20261001]', v_admin_id
  WHERE NOT EXISTS (SELECT 1 FROM public.data_tabungan WHERE santri_id = v_s1_id AND keterangan = 'DATA DEMO: Setoran awal tabungan santri [20261001]');

  INSERT INTO public.data_tabungan (santri_id, jenis_transaksi, nominal, saldo_sebelumnya, saldo_baru, tanggal_transaksi, keterangan, dicatat_oleh)
  SELECT v_s1_id, 'penarikan', 150000.00, 500000.00, 350000.00, CURRENT_DATE - 4, 'DATA DEMO: Penarikan uang saku bulanan [20261001]', v_admin_id
  WHERE NOT EXISTS (SELECT 1 FROM public.data_tabungan WHERE santri_id = v_s1_id AND keterangan = 'DATA DEMO: Penarikan uang saku bulanan [20261001]');

  INSERT INTO public.data_tabungan (santri_id, jenis_transaksi, nominal, saldo_sebelumnya, saldo_baru, tanggal_transaksi, keterangan, dicatat_oleh)
  SELECT v_s2_id, 'setoran', 400000.00, 0.00, 400000.00, CURRENT_DATE - 12, 'DATA DEMO: Setoran tabungan wali santri [20261002]', v_admin_id
  WHERE NOT EXISTS (SELECT 1 FROM public.data_tabungan WHERE santri_id = v_s2_id AND keterangan = 'DATA DEMO: Setoran tabungan wali santri [20261002]');

  INSERT INTO public.data_tabungan (santri_id, jenis_transaksi, nominal, saldo_sebelumnya, saldo_baru, tanggal_transaksi, keterangan, dicatat_oleh)
  SELECT v_s3_id, 'setoran', 300000.00, 0.00, 300000.00, CURRENT_DATE - 11, 'DATA DEMO: Setoran tabungan awal [20261003]', v_admin_id
  WHERE NOT EXISTS (SELECT 1 FROM public.data_tabungan WHERE santri_id = v_s3_id AND keterangan = 'DATA DEMO: Setoran tabungan awal [20261003]');

  INSERT INTO public.data_tabungan (santri_id, jenis_transaksi, nominal, saldo_sebelumnya, saldo_baru, tanggal_transaksi, keterangan, dicatat_oleh)
  SELECT v_s3_id, 'penarikan', 100000.00, 300000.00, 200000.00, CURRENT_DATE - 3, 'DATA DEMO: Penarikan kebutuhan kitab & alat tulis [20261003]', v_admin_id
  WHERE NOT EXISTS (SELECT 1 FROM public.data_tabungan WHERE santri_id = v_s3_id AND keterangan = 'DATA DEMO: Penarikan kebutuhan kitab & alat tulis [20261003]');

  INSERT INTO public.data_tabungan (santri_id, jenis_transaksi, nominal, saldo_sebelumnya, saldo_baru, tanggal_transaksi, keterangan, dicatat_oleh)
  SELECT v_s4_id, 'setoran', 250000.00, 0.00, 250000.00, CURRENT_DATE - 7, 'DATA DEMO: Setoran tabungan santri [20261004]', v_admin_id
  WHERE NOT EXISTS (SELECT 1 FROM public.data_tabungan WHERE santri_id = v_s4_id AND keterangan = 'DATA DEMO: Setoran tabungan santri [20261004]');

  INSERT INTO public.data_tabungan (santri_id, jenis_transaksi, nominal, saldo_sebelumnya, saldo_baru, tanggal_transaksi, keterangan, dicatat_oleh)
  SELECT v_s5_id, 'setoran', 600000.00, 0.00, 600000.00, CURRENT_DATE - 9, 'DATA DEMO: Setoran awal tabungan santri [20261005]', v_admin_id
  WHERE NOT EXISTS (SELECT 1 FROM public.data_tabungan WHERE santri_id = v_s5_id AND keterangan = 'DATA DEMO: Setoran awal tabungan santri [20261005]');

  INSERT INTO public.data_tabungan (santri_id, jenis_transaksi, nominal, saldo_sebelumnya, saldo_baru, tanggal_transaksi, keterangan, dicatat_oleh)
  SELECT v_s5_id, 'penarikan', 100000.00, 600000.00, 500000.00, CURRENT_DATE - 1, 'DATA DEMO: Penarikan perlengkapan asrama [20261005]', v_admin_id
  WHERE NOT EXISTS (SELECT 1 FROM public.data_tabungan WHERE santri_id = v_s5_id AND keterangan = 'DATA DEMO: Penarikan perlengkapan asrama [20261005]');

  -- Sinkronkan cache saldo_tabungan pada 5 santri demo tepat dari ledger data_tabungan
  UPDATE public.santri s
  SET saldo_tabungan = COALESCE((
    SELECT SUM(CASE WHEN t.jenis_transaksi = 'setoran' THEN t.nominal ELSE -t.nominal END)
    FROM public.data_tabungan t
    WHERE t.santri_id = s.id
  ), 0.00)
  WHERE s.nomor_induk IN ('20261001', '20261002', '20261003', '20261004', '20261005');

  -- 6. Tabel log_pengiriman_tunggakan (riwayat notifikasi WhatsApp untuk tagihan yang sudah dikirim)
  INSERT INTO public.log_pengiriman_tunggakan (
    tunggakan_id, santri_id, no_wa_tujuan, tipe_pesan, isi_pesan, status_kirim, catatan_error, dikirim_pada
  )
  SELECT v_t1_id, v_s1_id, '081234561001', 'informasi_bulanan',
         'DATA DEMO: Assalamu''alaikum Bpk. Hendra Wijaya, informasi tagihan Ahmad Zaki Al-Faruq (Pembayaran 4 Bulanan) sebesar Rp1.200.000.',
         'terkirim', NULL, CURRENT_DATE - 10
  WHERE v_t1_id IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM public.log_pengiriman_tunggakan
      WHERE tunggakan_id = v_t1_id
        AND isi_pesan = 'DATA DEMO: Assalamu''alaikum Bpk. Hendra Wijaya, informasi tagihan Ahmad Zaki Al-Faruq (Pembayaran 4 Bulanan) sebesar Rp1.200.000.'
    );

  INSERT INTO public.log_pengiriman_tunggakan (
    tunggakan_id, santri_id, no_wa_tujuan, tipe_pesan, isi_pesan, status_kirim, catatan_error, dikirim_pada
  )
  SELECT v_t2_id, v_s2_id, '081234561002', 'informasi_bulanan',
         'DATA DEMO: Assalamu''alaikum Ibu Siti Aminah, sisa tagihan Muhammad Yusuf Hakim (Pembayaran 4 Bulanan) adalah Rp500.000.',
         'terkirim', NULL, CURRENT_DATE - 3
  WHERE v_t2_id IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM public.log_pengiriman_tunggakan
      WHERE tunggakan_id = v_t2_id
        AND isi_pesan = 'DATA DEMO: Assalamu''alaikum Ibu Siti Aminah, sisa tagihan Muhammad Yusuf Hakim (Pembayaran 4 Bulanan) adalah Rp500.000.'
    );

  INSERT INTO public.log_pengiriman_tunggakan (
    tunggakan_id, santri_id, no_wa_tujuan, tipe_pesan, isi_pesan, status_kirim, catatan_error, dikirim_pada
  )
  SELECT v_t3_id, v_s3_id, '081234561003', 'pengingat_otomatis',
         'DATA DEMO: Assalamu''alaikum Bpk. Ridwan Kamiluddin, pengingat tagihan Daftar Ulang Abdurrahman Faiz sebesar Rp1.500.000 telah melewati batas pembayaran.',
         'terkirim', NULL, CURRENT_DATE - 2
  WHERE v_t3_id IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM public.log_pengiriman_tunggakan
      WHERE tunggakan_id = v_t3_id
        AND isi_pesan = 'DATA DEMO: Assalamu''alaikum Bpk. Ridwan Kamiluddin, pengingat tagihan Daftar Ulang Abdurrahman Faiz sebesar Rp1.500.000 telah melewati batas pembayaran.'
    );

  INSERT INTO public.log_pengiriman_tunggakan (
    tunggakan_id, santri_id, no_wa_tujuan, tipe_pesan, isi_pesan, status_kirim, catatan_error, dikirim_pada
  )
  SELECT v_t5_id, v_s5_id, '081234561005', 'informasi_bulanan',
         'DATA DEMO: Assalamu''alaikum Ibu Nurhayati, tagihan Ujian Salman Al-Farisi sebesar Rp350.000 telah tercatat.',
         'terkirim', NULL, CURRENT_DATE - 6
  WHERE v_t5_id IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM public.log_pengiriman_tunggakan
      WHERE tunggakan_id = v_t5_id
        AND isi_pesan = 'DATA DEMO: Assalamu''alaikum Ibu Nurhayati, tagihan Ujian Salman Al-Farisi sebesar Rp350.000 telah tercatat.'
    );

  -- 7. Tabel pengumuman (3 contoh pengumuman untuk Admin dan Wali Santri)
  INSERT INTO public.pengumuman (tanggal, judul, isi, kategori, created_by)
  SELECT CURRENT_DATE - 4,
         'DATA DEMO: Jadwal Pembayaran Syahriah 4 Bulanan Semester Ini',
         'DATA DEMO: Diberitahukan kepada seluruh wali santri Pondok Pesantren Ulumul Qur''an Putra bahwa pembayaran Syahriah dapat dilakukan melalui Virtual Account BSI maupun tunai di kantor administrasi pondok.',
         'Pembayaran', v_admin_id
  WHERE NOT EXISTS (
    SELECT 1 FROM public.pengumuman WHERE judul = 'DATA DEMO: Jadwal Pembayaran Syahriah 4 Bulanan Semester Ini'
  );

  INSERT INTO public.pengumuman (tanggal, judul, isi, kategori, created_by)
  SELECT CURRENT_DATE - 2,
         'DATA DEMO: Persiapan Ujian Tahfidz & Evaluasi Tengah Semester',
         'DATA DEMO: Pelaksanaan ujian tahfidz dan evaluasi belajar santri akan dilaksanakan pada pekan mendatang. Mohon doa dan dukungan wali santri agar ananda diberikan kelancaran.',
         'Kegiatan', v_admin_id
  WHERE NOT EXISTS (
    SELECT 1 FROM public.pengumuman WHERE judul = 'DATA DEMO: Persiapan Ujian Tahfidz & Evaluasi Tengah Semester'
  );

  INSERT INTO public.pengumuman (tanggal, judul, isi, kategori, created_by)
  SELECT CURRENT_DATE,
         'DATA DEMO: Layanan Jam Operasional Kantor Bendahara Pondok',
         'DATA DEMO: Pelayanan transaksi tabungan santri dan konfirmasi kuitansi pembayaran tunai dibuka setiap hari Sabtu–Kamis pukul 08.00–14.00 WIB.',
         'Informasi', v_admin_id
  WHERE NOT EXISTS (
    SELECT 1 FROM public.pengumuman WHERE judul = 'DATA DEMO: Layanan Jam Operasional Kantor Bendahara Pondok'
  );
END $$;

COMMIT;
