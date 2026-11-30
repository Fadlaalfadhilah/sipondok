-- SIPONDOK DB - schema template (tanpa akun/data contoh)
-- MariaDB 10.4+ / MySQL 8 compatible target
-- Import file ini ke phpMyAdmin untuk membuat struktur database.
-- Akun admin/wali dibuat melalui aplikasi dengan password_hash/bcrypt/Argon2,
-- jangan menyimpan password teks biasa atau placeholder sebagai password_hash.
-- Saldo tabungan dihitung dari ledger data_tabungan; saldo_tabungan pada santri
-- hanya boleh menjadi cache/snapshot yang diperbarui dalam transaksi database.
-- Pembayaran dan perubahan sisa tagihan harus diproses dalam satu DB transaction.
-- Santri/tagihan/transaksi historis sebaiknya dinonaktifkan/diarsipkan, bukan dihapus.
-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: 127.0.0.1
-- Waktu pembuatan: 28 Nov 2026 pada 07.30
-- Versi server: 10.4.32-MariaDB
-- Versi PHP: 8.2.12

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `sipondok_db`
CREATE DATABASE IF NOT EXISTS `sipondok_db` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `sipondok_db`;
--

-- --------------------------------------------------------

--
-- Struktur dari tabel `data_pembayaran`
--

CREATE TABLE `data_pembayaran` (
  `id` int(11) NOT NULL,
  `nomor_kuitansi` varchar(40) NOT NULL,
  `santri_id` int(11) NOT NULL,
  `tunggakan_id` int(11) DEFAULT NULL,
  `jenis_pembayaran` varchar(80) NOT NULL,
  `metode_pembayaran` enum('Tunai','Virtual Account BSI') NOT NULL DEFAULT 'Tunai',
  `nominal` decimal(15,2) NOT NULL,
  `tanggal_bayar` date NOT NULL,
  `status_verifikasi` enum('sah','ditolak') NOT NULL DEFAULT 'sah',
  `alasan_penolakan` varchar(255) DEFAULT NULL,
  `dicatat_oleh` int(11) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- --------------------------------------------------------

--
-- Struktur dari tabel `data_tabungan`
--

CREATE TABLE `data_tabungan` (
  `id` int(11) NOT NULL,
  `santri_id` int(11) NOT NULL,
  `jenis_transaksi` enum('setoran','penarikan') NOT NULL,
  `nominal` decimal(15,2) NOT NULL,
  `saldo_sebelumnya` decimal(15,2) NOT NULL,
  `saldo_baru` decimal(15,2) NOT NULL,
  `tanggal_transaksi` datetime NOT NULL DEFAULT current_timestamp(),
  `keterangan` varchar(150) DEFAULT NULL,
  `dicatat_oleh` int(11) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- --------------------------------------------------------

--
-- Struktur dari tabel `data_tunggakan`
--

CREATE TABLE `data_tunggakan` (
  `id` int(11) NOT NULL,
  `santri_id` int(11) NOT NULL,
  `jenis_tagihan` enum('Pembayaran 4 Bulanan','Daftar Ulang Tahunan','Kegiatan Panggung','Ujian','Lainnya') NOT NULL,
  `keterangan` varchar(150) NOT NULL,
  `nominal_tagihan` decimal(15,2) NOT NULL,
  `sisa_nominal` decimal(15,2) NOT NULL,
  `batas_pembayaran` date NOT NULL,
  `status_lunas` enum('belum_lunas','sebagian','lunas') NOT NULL DEFAULT 'belum_lunas',
  `status_pengiriman` enum('belum_dikirim','terkirim','gagal_kontak') NOT NULL DEFAULT 'belum_dikirim',
  `terakhir_dikirim` datetime DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- --------------------------------------------------------

--
-- Struktur dari tabel `log_pengiriman_tunggakan`
--

CREATE TABLE `log_pengiriman_tunggakan` (
  `id` int(11) NOT NULL,
  `tunggakan_id` int(11) NOT NULL,
  `santri_id` int(11) NOT NULL,
  `no_wa_tujuan` varchar(20) NOT NULL,
  `tipe_pesan` enum('informasi_bulanan','pengingat_otomatis') NOT NULL,
  `isi_pesan` text NOT NULL,
  `status_kirim` enum('terkirim','gagal') NOT NULL,
  `catatan_error` varchar(255) DEFAULT NULL,
  `dikirim_pada` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Struktur dari tabel `santri`
--

CREATE TABLE `santri` (
  `id` int(11) NOT NULL,
  `nomor_induk` varchar(30) NOT NULL,
  `nama_santri` varchar(120) NOT NULL,
  `kelas` varchar(30) NOT NULL,
  `nama_wali` varchar(100) NOT NULL,
  `no_wa_wali` varchar(20) NOT NULL,
  `wali_user_id` int(11) DEFAULT NULL,
  `saldo_tabungan` decimal(15,2) NOT NULL DEFAULT 0.00,
  `status_aktif` enum('aktif','lulus','nonaktif') NOT NULL DEFAULT 'aktif',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- --------------------------------------------------------

--
-- Struktur dari tabel `users`
--

CREATE TABLE `users` (
  `id` int(11) NOT NULL,
  `nama_lengkap` varchar(100) NOT NULL,
  `username` varchar(50) NOT NULL,
  `no_wa` varchar(20) DEFAULT NULL,
  `password_hash` varchar(255) NOT NULL,
  `role` enum('admin','wali_santri') NOT NULL DEFAULT 'wali_santri',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


--
-- Indexes for dumped tables
--

--
-- Indeks untuk tabel `data_pembayaran`
--
ALTER TABLE `data_pembayaran`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `nomor_kuitansi` (`nomor_kuitansi`),
  ADD KEY `idx_pembayaran_tanggal` (`tanggal_bayar`),
  ADD KEY `fk_pembayaran_santri` (`santri_id`),
  ADD KEY `fk_pembayaran_tunggakan` (`tunggakan_id`),
  ADD KEY `fk_pembayaran_admin` (`dicatat_oleh`);

--
-- Indeks untuk tabel `data_tabungan`
--
ALTER TABLE `data_tabungan`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_tabungan_santri_tgl` (`santri_id`,`tanggal_transaksi`),
  ADD KEY `fk_tabungan_admin` (`dicatat_oleh`);

--
-- Indeks untuk tabel `data_tunggakan`
--
ALTER TABLE `data_tunggakan`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_tunggakan_status` (`status_lunas`),
  ADD KEY `fk_tunggakan_santri` (`santri_id`);

--
-- Indeks untuk tabel `log_pengiriman_tunggakan`
--
ALTER TABLE `log_pengiriman_tunggakan`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_log_tunggakan` (`tunggakan_id`),
  ADD KEY `fk_log_santri` (`santri_id`);

--
-- Indeks untuk tabel `santri`
--
ALTER TABLE `santri`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `nomor_induk` (`nomor_induk`),
  ADD KEY `idx_santri_nama` (`nama_santri`),
  ADD KEY `fk_santri_wali` (`wali_user_id`);

--
-- Indeks untuk tabel `users`
--
ALTER TABLE `users`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `username` (`username`);

--
-- AUTO_INCREMENT untuk tabel yang dibuang
--

--
-- AUTO_INCREMENT untuk tabel `data_pembayaran`
--
ALTER TABLE `data_pembayaran`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=1;

--
-- AUTO_INCREMENT untuk tabel `data_tabungan`
--
ALTER TABLE `data_tabungan`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=1;

--
-- AUTO_INCREMENT untuk tabel `data_tunggakan`
--
ALTER TABLE `data_tunggakan`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=1;

--
-- AUTO_INCREMENT untuk tabel `log_pengiriman_tunggakan`
--
ALTER TABLE `log_pengiriman_tunggakan`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT untuk tabel `santri`
--
ALTER TABLE `santri`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=1;

--
-- AUTO_INCREMENT untuk tabel `users`
--
ALTER TABLE `users`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=1;

--
-- Ketidakleluasaan untuk tabel pelimpahan (Dumped Tables)
--

--
-- Ketidakleluasaan untuk tabel `data_pembayaran`
--
ALTER TABLE `data_pembayaran`
  ADD CONSTRAINT `fk_pembayaran_admin` FOREIGN KEY (`dicatat_oleh`) REFERENCES `users` (`id`),
  ADD CONSTRAINT `fk_pembayaran_santri` FOREIGN KEY (`santri_id`) REFERENCES `santri` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `fk_pembayaran_tunggakan` FOREIGN KEY (`tunggakan_id`) REFERENCES `data_tunggakan` (`id`) ON DELETE SET NULL;

--
-- Ketidakleluasaan untuk tabel `data_tabungan`
--
ALTER TABLE `data_tabungan`
  ADD CONSTRAINT `fk_tabungan_admin` FOREIGN KEY (`dicatat_oleh`) REFERENCES `users` (`id`),
  ADD CONSTRAINT `fk_tabungan_santri` FOREIGN KEY (`santri_id`) REFERENCES `santri` (`id`) ON DELETE RESTRICT;

--
-- Ketidakleluasaan untuk tabel `data_tunggakan`
--
ALTER TABLE `data_tunggakan`
  ADD CONSTRAINT `fk_tunggakan_santri` FOREIGN KEY (`santri_id`) REFERENCES `santri` (`id`) ON DELETE RESTRICT;

--
-- Ketidakleluasaan untuk tabel `log_pengiriman_tunggakan`
--
ALTER TABLE `log_pengiriman_tunggakan`
  ADD CONSTRAINT `fk_log_santri` FOREIGN KEY (`santri_id`) REFERENCES `santri` (`id`) ON DELETE RESTRICT,
  ADD CONSTRAINT `fk_log_tunggakan` FOREIGN KEY (`tunggakan_id`) REFERENCES `data_tunggakan` (`id`) ON DELETE RESTRICT;

--
-- Ketidakleluasaan untuk tabel `santri`
--
ALTER TABLE `santri`
  ADD CONSTRAINT `fk_santri_wali` FOREIGN KEY (`wali_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
