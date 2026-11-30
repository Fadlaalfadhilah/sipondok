import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMonthlyPaymentArrearsSeries,
  calculateNewSavingsBalance,
  isNomorIndukUnique,
  isPastDueDate,
  isValidWhatsAppContact,
  searchSantri,
} from './sipondokLogic';
import {
  buildAvatarStoragePath,
  isDirectImageUrl,
  validateProfilePhotoFile,
} from '../services/profileStorage';

const sampleSantri = [
  {
    id: 1,
    nomor_induk: '20240101',
    nama_santri: 'Ahmad Fauzan',
    nama_wali: 'Bpk. Hendra Kusuma',
  },
  {
    id: 2,
    nomor_induk: '20250214',
    nama_santri: 'Ahmad Fauzan',
    nama_wali: 'Bpk. Ridwan Hakim',
  },
];

test('setoran tabungan menambah saldo dengan benar', () => {
  const res = calculateNewSavingsBalance(50000, 'setoran', 25000);
  assert.equal(res.ok, true);
  assert.equal(res.saldoBaru, 75000);
});

test('penarikan tabungan mengurangi saldo dan menolak jika melebihi saldo', () => {
  const okRes = calculateNewSavingsBalance(100000, 'penarikan', 40000);
  assert.equal(okRes.ok, true);
  assert.equal(okRes.saldoBaru, 60000);

  const failRes = calculateNewSavingsBalance(50000, 'penarikan', 75000);
  assert.equal(failRes.ok, false);
  assert.match(failRes.error ?? '', /melebihi saldo/i);
});

test('validasi keunikan nomor induk santri menolak duplikat dan mengizinkan edit diri sendiri', () => {
  assert.equal(isNomorIndukUnique('20240101', sampleSantri), false);
  assert.equal(isNomorIndukUnique('20240101', sampleSantri, 1), true);
  assert.equal(isNomorIndukUnique('20260309', sampleSantri), true);
});

test('pencarian santri dapat membedakan santri bernama sama lewat nomor induk', () => {
  const byName = searchSantri(sampleSantri, 'Ahmad Fauzan');
  assert.equal(byName.length, 2);

  const byNis = searchSantri(sampleSantri, '20250214');
  assert.equal(byNis.length, 1);
  assert.equal(byNis[0]?.id, 2);
});

test('deteksi lewat batas pembayaran dan validasi nomor WhatsApp wali', () => {
  assert.equal(
    isPastDueDate(
      { sisa_nominal: 800000, status_lunas: 'sebagian', batas_pembayaran: '2026-11-10' },
      '2026-11-28'
    ),
    true
  );
  assert.equal(
    isPastDueDate(
      { sisa_nominal: 0, status_lunas: 'lunas', batas_pembayaran: '2026-11-10' },
      '2026-11-28'
    ),
    false
  );
  assert.equal(isValidWhatsAppContact('081234567890'), true);
  assert.equal(isValidWhatsAppContact('08123'), false);
});

test('agregasi grafik pembayaran dan tunggakan bulanan hanya menghitung pembayaran sah & tagihan belum lunas', () => {
  const series = buildMonthlyPaymentArrearsSeries(
    [
      { nominal: 500000, tanggal_bayar: '2026-10-05', status_verifikasi: 'sah' },
      { nominal: 250000, tanggal_bayar: '2026-10-20', status_verifikasi: 'ditolak' },
      { nominal: 800000, tanggal_bayar: '2026-11-12', status_verifikasi: 'sah' },
    ],
    [
      { sisa_nominal: 300000, batas_pembayaran: '2026-11-25', status_lunas: 'sebagian' },
      { sisa_nominal: 0, batas_pembayaran: '2026-11-25', status_lunas: 'lunas' },
    ],
    3,
    new Date('2026-11-15T00:00:00')
  );

  assert.equal(series.length, 3);
  assert.deepEqual(series[1], { bulan: "Okt '26", pembayaran: 500000, tunggakan: 0 });
  assert.deepEqual(series[2], { bulan: "Nov '26", pembayaran: 800000, tunggakan: 300000 });
});

test('validasi file foto profil & helper path Supabase Storage', () => {
  const validPng = new File([new Uint8Array(1024)], 'avatar.png', { type: 'image/png' });
  assert.equal(validateProfilePhotoFile(validPng).ok, true);

  const badExt = new File([new Uint8Array(512)], 'dokumen.pdf', { type: 'application/pdf' });
  assert.equal(validateProfilePhotoFile(badExt).ok, false);

  const tooBig = new File([new Uint8Array(6 * 1024 * 1024)], 'besar.jpg', { type: 'image/jpeg' });
  assert.equal(validateProfilePhotoFile(tooBig).ok, false);

  assert.equal(isDirectImageUrl('https://example.com/a.jpg'), true);
  assert.equal(isDirectImageUrl('users/uuid/123.jpg'), false);

  const path = buildAvatarStoragePath('santri', 42, 'photo.webp');
  assert.match(path, /^santri\/42\/\d+-[a-z0-9]+\.webp$/);
});
