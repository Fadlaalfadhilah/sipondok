import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendPinDigit,
  applyPaymentVerificationDecision,
  buildAdminActivityTimeline,
  buildAdminPriorityNotifications,
  buildMonthlyPaymentArrearsSeries,
  buildMonthlySavingsSeries,
  buildSantriDistribution,
  buildWaliLoginNotifications,
  calculateNewSavingsBalance,
  calculateWaliPaymentProgress,
  computeBillStateAfterVerifiedPayment,
  computeNotificationReadSummary,
  extractSortedKelasOptions,
  filterSantriByKelasAndQuery,
  formatWaktuIndonesia,
  getStatusVerifikasiLabel,
  groupSantriByKelas,
  isApproachingDueDate,
  isBsiMethod,
  isNomorIndukUnique,
  isPastDueDate,
  isValidSixDigitPin,
  isValidWhatsAppContact,
  mapAdminNotifsToUnified,
  mapWaliNotifsToUnified,
  removeLastPinDigit,
  searchSantri,
  validatePaymentNominalAgainstRemaining,
} from './sipondokLogic';
import {
  clearRecognizedWaliDevice,
  readRecognizedWaliDevice,
  RECOGNIZED_WALI_DEVICE_STORAGE_KEY,
  saveRecognizedWaliDevice,
  type StorageLike,
} from './waliDeviceStorage';
import {
  buildAvatarStoragePath,
  isDirectImageUrl,
  validateProfilePhotoFile,
} from '../services/profileStorage';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  detectServiceRoleKey,
  maskSupabaseKey,
  validateSupabaseClientConfig,
} from '../lib/supabase';
import { prepareLegacyMysqlImport } from './legacySqlImportPrep';
import {
  createServerAdminClient,
  getServerSupabaseEnv,
  inspectServiceRoleKey,
} from '../../server/lib/supabaseServer';
import {
  detectProofMagicType,
  parseProofUploadPayload,
  validateNotificationIdsPayload,
} from '../../server/routes/supabaseAdminRoutes';
import {
  buildReminderTemplatePayload,
  buildWhatsAppReminderIdempotencyKey,
  extractWebhookStatusUpdates,
  getWhatsAppIntegrationConfig,
  normalizeIndonesianWhatsAppE164,
  resolveNextDeliveryStatus,
  sendWhatsAppTemplateMessage,
  verifyMetaWebhookSignature,
} from '../../server/services/whatsappCloudService';
import { createApiApp } from '../../server/app';
import { normalizeVercelRequestUrl } from '../../api/index';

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

  const pathStr = buildAvatarStoragePath('santri', 42, 'photo.webp');
  assert.match(pathStr, /^santri\/42\/\d+-[a-z0-9]+\.webp$/);
});

test('validasi konfigurasi URL & key Supabase menolak key tertukar dan menormalisasi path /rest/v1', () => {
  const swapped = validateSupabaseClientConfig(
    'sb_publishable_abc123',
    'https://vmggardqbovgmyxmovnr.supabase.co/rest/v1/'
  );
  assert.equal(swapped.ok, false);
  assert.match(swapped.error ?? '', /tertukar/i);

  const badUrl = validateSupabaseClientConfig('not-a-url', 'sb_publishable_abc1234567890');
  assert.equal(badUrl.ok, false);
  assert.equal(badUrl.keyValid, true);
  assert.equal(maskSupabaseKey(badUrl.anonKey), 'sb_publishab••••7890');
  assert.match(badUrl.error ?? '', /tidak valid/i);

  const normalizedHostOnly = validateSupabaseClientConfig(
    'VITE_SUPABASE_URL=vmggardqbovgmyxmovnr.supabase.co',
    'sb_publishable_abc123'
  );
  assert.equal(normalizedHostOnly.ok, true);
  assert.equal(
    normalizedHostOnly.url,
    'https://vmggardqbovgmyxmovnr.supabase.co'
  );

  const validWithRest = validateSupabaseClientConfig(
    'https://vmggardqbovgmyxmovnr.supabase.co/rest/v1/',
    'sb_publishable_abc123'
  );
  assert.equal(validWithRest.ok, true);
  assert.equal(validWithRest.url, 'https://vmggardqbovgmyxmovnr.supabase.co');
  assert.equal(validWithRest.error, null);

  const postgresUri = validateSupabaseClientConfig(
    'postgresql://postgres:pass@db.vmggardqbovgmyxmovnr.supabase.co:5432/postgres',
    'sb_publishable_abc123'
  );
  assert.equal(postgresUri.ok, false);
  assert.match(postgresUri.error ?? '', /PostgreSQL/i);

  const bareRef = validateSupabaseClientConfig(
    'iyhpmohhclngouuvexwf',
    'sb_publishable_abc123'
  );
  assert.equal(bareRef.ok, false);
  assert.match(bareRef.error ?? '', /https:\/\/iyhpmohhclngouuvexwf\.supabase\.co/);

  const whitespaceKey = validateSupabaseClientConfig(
    'https://example-pondok.supabase.co',
    'sb_publishable_abc 123'
  );
  assert.equal(whitespaceKey.ok, false);
  assert.match(whitespaceKey.error ?? '', /spasi/i);
});

test('keamanan frontend menolak service_role / sb_secret_ dan menyamarkan tampilan key', () => {
  assert.equal(detectServiceRoleKey('sb_secret_dummy123456'), true);
  const serviceJwtPayload = Buffer.from(
    JSON.stringify({ iss: 'supabase', role: 'service_role' })
  ).toString('base64url');
  const fakeServiceJwt = `eyJhbGciOiJIUzI1NiJ9.${serviceJwtPayload}.sig`;
  assert.equal(detectServiceRoleKey(fakeServiceJwt), true);

  const rejected = validateSupabaseClientConfig(
    'https://newproject.supabase.co',
    fakeServiceJwt
  );
  assert.equal(rejected.ok, false);
  assert.equal(rejected.isForbiddenSecretKey, true);
  assert.match(rejected.error ?? '', /service_role/i);

  const anonJwtPayload = Buffer.from(
    JSON.stringify({ iss: 'supabase', role: 'anon' })
  ).toString('base64url');
  const fakeAnonJwt = `eyJhbGciOiJIUzI1NiJ9.${anonJwtPayload}.sig1234`;
  assert.equal(detectServiceRoleKey(fakeAnonJwt), false);
  assert.equal(maskSupabaseKey(fakeAnonJwt), 'eyJhbGciOiJI••••1234');
});

test('inspeksi file SQL lama mendeteksi template kosong vs dump berisi data dengan deduplikasi PostgreSQL', () => {
  const existingSqlPath = path.resolve(
    process.cwd(),
    'public/assets/aistudio/sipondok_db_revisi_65f34531.sql'
  );
  const templateSql = fs.readFileSync(existingSqlPath, 'utf8');
  const templateCheck = prepareLegacyMysqlImport(templateSql);
  assert.equal(templateCheck.summary.hasInsertData, false);
  assert.equal(templateCheck.summary.isSchemaTemplateOnly, true);

  const sampleDump = `
    INSERT INTO \`users\` (\`id\`, \`nama_lengkap\`, \`username\`, \`no_wa\`, \`password_hash\`, \`role\`) VALUES
    (1, 'Ustadz Admin', 'admin1', '081234567890', '$2y$10$hash', 'admin'),
    (2, 'Bapak Wali', 'wali1', '081298765432', '$2y$10$hash', 'wali_santri');

    INSERT INTO \`santri\` (\`id\`, \`nomor_induk\`, \`nama_santri\`, \`kelas\`, \`nama_wali\`, \`no_wa_wali\`, \`wali_user_id\`, \`saldo_tabungan\`, \`status_aktif\`) VALUES
    (10, '2025001', 'Zaid Abdullah', 'VII A', 'Bapak Wali', '081298765432', 2, 150000.00, 'aktif'),
    (11, '2025001', 'Zaid Abdullah Duplikat', 'VII A', 'Bapak Wali', '081298765432', 2, 150000.00, 'aktif');

    INSERT INTO \`data_tunggakan\` (\`id\`, \`santri_id\`, \`jenis_tagihan\`, \`keterangan\`, \`nominal_tagihan\`, \`sisa_nominal\`, \`batas_pembayaran\`, \`status_lunas\`, \`status_pengiriman\`) VALUES
    (100, 10, 'Pembayaran 4 Bulanan', 'Periode 1', 1200000.00, 600000.00, '2026-12-10', 'sebagian', 'belum_dikirim'),
    (101, 10, 'Pembayaran 4 Bulanan', 'Periode 1', 1200000.00, 600000.00, '2026-12-10', 'sebagian', 'belum_dikirim');

    INSERT INTO \`data_pembayaran\` (\`id\`, \`nomor_kuitansi\`, \`santri_id\`, \`tunggakan_id\`, \`jenis_pembayaran\`, \`metode_pembayaran\`, \`nominal\`, \`tanggal_bayar\`, \`status_verifikasi\`, \`dicatat_oleh\`) VALUES
    (200, 'KWT-001', 10, 100, 'Pembayaran 4 Bulanan', 'Tunai', 600000.00, '2026-11-20', 'sah', 1),
    (201, 'KWT-001', 10, 100, 'Pembayaran 4 Bulanan', 'Tunai', 600000.00, '2026-11-20', 'sah', 1);

    INSERT INTO \`data_tabungan\` (\`id\`, \`santri_id\`, \`jenis_transaksi\`, \`nominal\`, \`saldo_sebelumnya\`, \`saldo_baru\`, \`tanggal_transaksi\`, \`keterangan\`, \`dicatat_oleh\`) VALUES
    (300, 10, 'setoran', 150000.00, 0.00, 150000.00, '2026-11-15 08:30:00', 'Setoran awal', 1),
    (301, 10, 'setoran', 150000.00, 0.00, 150000.00, '2026-11-15 09:00:00', 'Setoran awal', 1);
  `;

  const parsed = prepareLegacyMysqlImport(sampleDump);
  assert.equal(parsed.summary.hasInsertData, true);
  assert.equal(parsed.summary.rowCounts.users, 2);
  assert.equal(parsed.summary.rowCounts.santri, 1);
  assert.equal(parsed.summary.duplicateCountsInFile.santri, 1);
  assert.equal(parsed.summary.rowCounts.data_tunggakan, 1);
  assert.equal(parsed.summary.duplicateCountsInFile.data_tunggakan, 1);
  assert.equal(parsed.summary.rowCounts.data_pembayaran, 1);
  assert.equal(parsed.summary.duplicateCountsInFile.data_pembayaran, 1);
  assert.equal(parsed.summary.rowCounts.data_tabungan, 1);
  assert.equal(parsed.summary.duplicateCountsInFile.data_tabungan, 1);
  assert.match(parsed.postgresImportSql, /ON CONFLICT \(nomor_induk\) DO NOTHING/);
  assert.match(parsed.postgresImportSql, /ON CONFLICT \(nomor_kuitansi\) DO NOTHING/);
  assert.match(parsed.postgresImportSql, /AND NOT EXISTS/);
});

test('server env menyelaraskan VITE_SUPABASE_* aktif dan mendeteksi secret lama yang tidak cocok', () => {
  const prev = {
    VITE_SUPABASE_URL: process.env.VITE_SUPABASE_URL,
    VITE_SUPABASE_ANON_KEY: process.env.VITE_SUPABASE_ANON_KEY,
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  };

  try {
    process.env.VITE_SUPABASE_URL = 'https://iyhpmohhclngouuvexwf.supabase.co';
    process.env.VITE_SUPABASE_ANON_KEY = 'sb_publishable_new_key_123';
    process.env.SUPABASE_URL = 'https://oldproj.supabase.co';
    process.env.SUPABASE_ANON_KEY = 'sb_publishable_old_key_456';

    const wrongRefPayload = Buffer.from(
      JSON.stringify({ role: 'service_role', ref: 'oldproj' })
    ).toString('base64url');
    process.env.SUPABASE_SERVICE_ROLE_KEY = `eyJhbGciOiJIUzI1NiJ9.${wrongRefPayload}.sig`;

    const env = getServerSupabaseEnv();
    assert.equal(env.url, 'https://iyhpmohhclngouuvexwf.supabase.co');
    assert.equal(env.anonKey, 'sb_publishable_new_key_123');
    assert.equal(env.urlMismatch, true);
    assert.equal(env.anonKeyMismatch, true);
    assert.equal(createServerAdminClient(), null);
    assert.equal(env.secretsToUpdate.includes('SUPABASE_URL'), true);
    assert.equal(env.secretsToUpdate.includes('SUPABASE_ANON_KEY'), true);
    assert.equal(
      env.secretsToUpdate.includes('SUPABASE_SERVICE_ROLE_KEY'),
      true
    );

    const secretPayload = Buffer.from(
      JSON.stringify({ iss: 'supabase', role: 'service_role' })
    ).toString('base64url');
    process.env.VITE_SUPABASE_ANON_KEY = `eyJhbGciOiJIUzI1NiJ9.${secretPayload}.sig`;
    process.env.SUPABASE_ANON_KEY = 'sb_publishable_fallback_ok';
    const safeEnv = getServerSupabaseEnv();
    assert.equal(safeEnv.anonKey, 'sb_publishable_fallback_ok');
  } finally {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test('inspectServiceRoleKey menolak publishable/anon/ref berbeda dan menerima sb_secret atau service_role cocok', () => {
  const pubCheck = inspectServiceRoleKey(
    'sb_publishable_abc123',
    'https://iyhpmohhclngouuvexwf.supabase.co'
  );
  assert.equal(pubCheck.validForServerBypass, false);
  assert.equal(pubCheck.kind, 'publishable_key_wrong');

  const anonPayload = Buffer.from(
    JSON.stringify({ role: 'anon', ref: 'iyhpmohhclngouuvexwf' })
  ).toString('base64url');
  const anonCheck = inspectServiceRoleKey(
    `eyJhbGciOiJIUzI1NiJ9.${anonPayload}.sig`,
    'https://iyhpmohhclngouuvexwf.supabase.co'
  );
  assert.equal(anonCheck.validForServerBypass, false);
  assert.equal(anonCheck.kind, 'anon_jwt_wrong');

  const wrongRefPayload = Buffer.from(
    JSON.stringify({ role: 'service_role', ref: 'oldprojectref' })
  ).toString('base64url');
  const wrongRefCheck = inspectServiceRoleKey(
    `eyJhbGciOiJIUzI1NiJ9.${wrongRefPayload}.sig`,
    'https://iyhpmohhclngouuvexwf.supabase.co'
  );
  assert.equal(wrongRefCheck.validForServerBypass, false);
  assert.equal(wrongRefCheck.kind, 'project_mismatch');

  const secretCheck = inspectServiceRoleKey(
    'sb_secret_dummy_valid',
    'https://iyhpmohhclngouuvexwf.supabase.co'
  );
  assert.equal(secretCheck.validForServerBypass, true);
  assert.equal(secretCheck.kind, 'sb_secret');

  const validJwtPayload = Buffer.from(
    JSON.stringify({ role: 'service_role', ref: 'iyhpmohhclngouuvexwf' })
  ).toString('base64url');
  const validJwtCheck = inspectServiceRoleKey(
    `eyJhbGciOiJIUzI1NiJ9.${validJwtPayload}.sig`,
    'https://iyhpmohhclngouuvexwf.supabase.co'
  );
  assert.equal(validJwtCheck.validForServerBypass, true);
  assert.equal(validJwtCheck.kind, 'jwt_service_role');
});

test('normalizeVercelRequestUrl memulihkan path asli dari rewrite vercel.json sambil menjaga query param', () => {
  assert.equal(
    normalizeVercelRequestUrl('/api/index?__path=/api/supabase/status'),
    '/api/supabase/status'
  );
  assert.equal(
    normalizeVercelRequestUrl('/api/index?__path=/api/supabase/santri&page=2'),
    '/api/supabase/santri?page=2'
  );
  assert.equal(
    normalizeVercelRequestUrl('/api/index?__path=/supabase-runtime-config.js'),
    '/supabase-runtime-config.js'
  );
  assert.equal(
    normalizeVercelRequestUrl('/api/supabase/status?check=1'),
    '/api/supabase/status?check=1'
  );
});

test('agregasi grafik perkembangan tabungan bulanan menghitung saldo kumulatif secara akurat', () => {
  const series = buildMonthlySavingsSeries(
    [
      { jenis_transaksi: 'setoran', nominal: 100000, tanggal_transaksi: '2026-10-04' },
      { jenis_transaksi: 'penarikan', nominal: 30000, tanggal_transaksi: '2026-10-12' },
      { jenis_transaksi: 'setoran', nominal: 50000, tanggal_transaksi: '2026-11-08' },
    ],
    220000,
    3,
    new Date('2026-11-15T00:00:00')
  );

  assert.equal(series.length, 3);
  assert.deepEqual(series[0], {
    bulan: "Sep '26",
    setoran: 0,
    penarikan: 0,
    netto: 0,
    saldoKumulatif: 100000,
  });
  assert.deepEqual(series[1], {
    bulan: "Okt '26",
    setoran: 100000,
    penarikan: 30000,
    netto: 70000,
    saldoKumulatif: 170000,
  });
  assert.deepEqual(series[2], {
    bulan: "Nov '26",
    setoran: 50000,
    penarikan: 0,
    netto: 50000,
    saldoKumulatif: 220000,
  });
});

test('ringkasan distribusi santri menghitung status aktif dan sebaran kelas dengan rapi', () => {
  const summary = buildSantriDistribution([
    { status_aktif: 'aktif', kelas: 'VII A' },
    { status_aktif: 'aktif', kelas: 'VII A' },
    { status_aktif: 'lulus', kelas: 'XII IPA' },
    { status_aktif: 'nonaktif', kelas: 'VIII B' },
  ]);

  assert.equal(summary.total, 4);
  assert.equal(summary.aktif, 2);
  assert.equal(summary.lulus, 1);
  assert.equal(summary.nonaktif, 1);
  assert.deepEqual(summary.kelasBreakdown[0], { kelas: 'VII A', count: 2 });
});

test('timeline aktivitas admin menggabungkan pembayaran, tabungan, tunggakan belum lunas, dan pengumuman secara terurut', () => {
  const timeline = buildAdminActivityTimeline({
    pembayaran: [
      {
        id: 1,
        santri_id: 10,
        nama_santri: 'Ahmad Fauzan',
        jenis_pembayaran: 'SPP 4 Bulanan',
        metode_pembayaran: 'Tunai',
        nominal: 600000,
        tanggal_bayar: '2026-11-20',
        status_verifikasi: 'sah',
      },
    ],
    tabungan: [
      {
        id: 2,
        santri_id: 10,
        nama_santri: 'Ahmad Fauzan',
        jenis_transaksi: 'setoran',
        nominal: 150000,
        tanggal_transaksi: '2026-11-22',
      },
    ],
    tunggakan: [
      {
        id: 3,
        santri_id: 11,
        nama_santri: 'Zaid Abdullah',
        jenis_tagihan: 'Daftar Ulang Tahunan',
        sisa_nominal: 400000,
        batas_pembayaran: '2026-11-18',
        status_lunas: 'sebagian',
      },
      {
        id: 4,
        santri_id: 12,
        nama_santri: 'Bilal',
        jenis_tagihan: 'Pembayaran 4 Bulanan',
        sisa_nominal: 0,
        batas_pembayaran: '2026-11-25',
        status_lunas: 'lunas',
      },
    ],
    pengumuman: [
      {
        id: 'ann-1',
        judul: 'Jadwal Sambang Ahad',
        kategori: 'Informasi Pondok',
        tanggal: '2026-11-24',
      },
    ],
  });

  assert.equal(timeline.length, 4);
  assert.equal(timeline[0]?.kind, 'pengumuman');
  assert.equal(timeline[1]?.kind, 'tabungan');
  assert.equal(timeline[2]?.kind, 'pembayaran');
  assert.equal(timeline[3]?.kind, 'tunggakan');
});

test('progres pelunasan wali menghitung persentase lunas dan ringkasan tagihan anak', () => {
  const progress = calculateWaliPaymentProgress({
    tunggakanAnak: [
      { nominal_tagihan: 1000000, sisa_nominal: 0, status_lunas: 'lunas' },
      { nominal_tagihan: 1000000, sisa_nominal: 500000, status_lunas: 'sebagian' },
    ],
    pembayaranAnak: [
      { nominal: 1000000, status_verifikasi: 'sah' },
      { nominal: 500000, status_verifikasi: 'sah' },
      { nominal: 250000, status_verifikasi: 'ditolak' },
    ],
  });

  assert.equal(progress.totalPaid, 1500000);
  assert.equal(progress.totalOutstanding, 500000);
  assert.equal(progress.totalObligation, 2000000);
  assert.equal(progress.paidPercent, 75);
  assert.equal(progress.settledCount, 1);
  assert.equal(progress.totalBillsCount, 2);
});

test('notifikasi terbaru admin mengurutkan berdasarkan tanggal terbaru dengan label prioritas', () => {
  const notifs = buildAdminPriorityNotifications({
    referenceDate: '2026-12-01',
    tunggakan: [
      {
        id: 1,
        santri_id: 10,
        nama_santri: 'Salman Al-Farisi',
        kelas: 'VIII A',
        jenis_tagihan: 'Pembayaran 4 Bulanan',
        sisa_nominal: 400000,
        batas_pembayaran: '2026-12-20',
        status_lunas: 'belum_lunas',
        no_wa_wali: '081234567890',
        created_at: '2026-11-26T08:00:00Z',
      },
      {
        id: 2,
        santri_id: 11,
        nama_santri: 'Zaid Bin Tsabit',
        kelas: 'VII A',
        jenis_tagihan: 'Daftar Ulang Tahunan',
        sisa_nominal: 900000,
        batas_pembayaran: '2026-11-10',
        status_lunas: 'sebagian',
        no_wa_wali: '081234567899',
        created_at: '2026-11-25T08:00:00Z',
      },
      {
        id: 3,
        santri_id: 12,
        nama_santri: 'Bilal Bin Rabah',
        kelas: 'IX A',
        jenis_tagihan: 'Ujian',
        sisa_nominal: 250000,
        batas_pembayaran: '2026-12-15',
        status_lunas: 'belum_lunas',
        no_wa_wali: '1234',
        created_at: '2026-11-24T08:00:00Z',
      },
    ],
    pembayaran: [
      {
        id: 101,
        santri_id: 10,
        nama_santri: 'Salman Al-Farisi',
        jenis_pembayaran: 'Tabungan & SPP',
        metode_pembayaran: 'Tunai',
        nominal: 500000,
        tanggal_bayar: '2026-11-30',
        status_verifikasi: 'sah',
        alasan_penolakan: null,
        created_at: '2026-11-30T09:00:00Z',
      },
      {
        id: 102,
        santri_id: 13,
        nama_santri: 'Hamzah',
        jenis_pembayaran: 'Kegiatan Panggung',
        metode_pembayaran: 'Virtual Account BSI',
        nominal: 300000,
        tanggal_bayar: '2026-11-29',
        status_verifikasi: 'ditolak',
        alasan_penolakan: 'Nominal transfer tidak sesuai',
        created_at: '2026-11-29T09:00:00Z',
      },
    ],
    pengumuman: [
      {
        id: 'ann-1',
        judul: 'Libur Awal Ramadhan',
        isi: 'Jadwal kepulangan santri dimulai pekan depan.',
        kategori: 'Informasi',
        tanggal: '2026-11-28',
        created_at: '2026-11-28T07:30:00Z',
      },
    ],
    waliRequests: [
      {
        id: 50,
        status: 'menunggu',
        nomor_induk_input: '20261005',
        created_at: '2026-11-30T10:00:00Z',
        wali: {
          id: 'w-1',
          nama_lengkap: 'Bpk. Hasan',
          username: 'wali.hasan',
          email: null,
          no_wa: null,
        },
        santri: {
          id: 10,
          nomor_induk: '20261005',
          nama_santri: 'Salman Al-Farisi',
          kelas: 'VIII A',
          nama_wali: 'Bpk. Hasan',
          no_wa_wali: '081234567890',
          wali_user_id: null,
        },
      },
    ],
  });

  assert.equal(notifs[0]?.category, 'Pengajuan Wali');
  assert.equal(notifs[0]?.priority, 1);

  const sortTimestamps = notifs.map((n) => n.sortTimestamp);
  assert.deepEqual(
    sortTimestamps,
    [...sortTimestamps].sort((a, b) => b.localeCompare(a))
  );
  assert.equal(
    notifs.some((n) => n.category === 'Lewat Batas Bayar' && n.priority === 1),
    true
  );
});

test('notifikasi login wali menampilkan data terbaru terurut tanggal menurun dan bebas tanda strip', () => {
  const waliNotifs = buildWaliLoginNotifications({
    referenceDate: '2026-12-01',
    pengumuman: [
      {
        id: '1',
        judul: 'Jadwal Pengambilan Rapor Semester Ganjil',
        isi: 'Wali santri dimohon hadir pada hari Ahad pukul 08.00 WIB.',
        kategori: 'Informasi',
        tanggal: '2026-11-30',
        created_at: '2026-11-30T08:15:00Z',
      },
      {
        id: '2',
        judul: 'Edaran Pembayaran 4 Bulanan',
        isi: 'Mohon melunasi kewajiban sebelum pertengahan bulan.',
        kategori: 'Pembayaran',
        tanggal: '2026-11-25',
        created_at: '2026-11-25T07:00:00Z',
      },
    ],
    tunggakan: [
      {
        id: 10,
        nama_santri: 'Salman Al-Farisi',
        jenis_tagihan: 'Pembayaran 4 Bulanan',
        keterangan: 'Periode Des 2026',
        sisa_nominal: 600000,
        batas_pembayaran: '2026-11-20',
        status_lunas: 'belum_lunas',
        status_pengiriman: 'terkirim',
        terakhir_dikirim: '2026-11-28',
        created_at: '2026-11-28T06:00:00Z',
      },
    ],
    pembayaran: [
      {
        id: 21,
        nama_santri: 'Salman Al-Farisi',
        jenis_pembayaran: 'Ujian',
        metode_pembayaran: 'Virtual Account BSI',
        nominal: 250000,
        tanggal_bayar: '2026-11-29',
        status_verifikasi: 'sah',
        alasan_penolakan: null,
        created_at: '2026-11-29T10:30:00Z',
      },
    ],
    tabungan: [
      {
        id: 31,
        nama_santri: 'Salman Al-Farisi',
        jenis_transaksi: 'setoran',
        nominal: 150000,
        tanggal_transaksi: '2026-11-27',
        keterangan: 'Titipan uang saku bulanan',
        created_at: '2026-11-27T09:00:00Z',
      },
    ],
  });

  assert.equal(waliNotifs.length, 5);
  assert.equal(waliNotifs[0]?.category, 'Pengumuman Pondok');
  assert.equal(waliNotifs[1]?.category, 'Pembayaran Terbaru');
  assert.equal(waliNotifs[2]?.category, 'Informasi Tagihan');
  assert.equal(waliNotifs[2]?.isUrgent, true);
  assert.equal(waliNotifs[3]?.category, 'Mutasi Tabungan');
  assert.equal(waliNotifs[4]?.title, 'Edaran Pembayaran 4 Bulanan');

  const sortTimestamps = waliNotifs.map((n) => n.sortTimestamp);
  assert.deepEqual(
    sortTimestamps,
    [...sortTimestamps].sort((a, b) => b.localeCompare(a))
  );

  assert.equal(formatWaktuIndonesia('2026-11-30'), '');
  assert.match(formatWaktuIndonesia('2026-11-30T08:15:00Z'), /WIB$/);
});

test('pengelompokan kelas & filter santri per kelas mengurutkan kelas secara natural', () => {
  const rows = [
    { id: 1, nomor_induk: '202410', nama_santri: 'Zaid', nama_wali: 'Bpk. A', kelas: 'Kelas 10A' },
    { id: 2, nomor_induk: '202407B', nama_santri: 'Bilal', nama_wali: 'Bpk. B', kelas: 'Kelas 7B' },
    { id: 3, nomor_induk: '202407A', nama_santri: 'Ammar', nama_wali: 'Bpk. C', kelas: 'Kelas 7A' },
    { id: 4, nomor_induk: '202407A2', nama_santri: 'Ahsan', nama_wali: 'Bpk. D', kelas: 'Kelas 7A' },
    { id: 5, nomor_induk: '202400', nama_santri: 'Umar', nama_wali: 'Bpk. E', kelas: '' },
  ];

  assert.deepEqual(extractSortedKelasOptions(rows), [
    'Kelas 7A',
    'Kelas 7B',
    'Kelas 10A',
  ]);

  const grouped = groupSantriByKelas(rows);
  assert.deepEqual(
    grouped.map((g) => g.kelas),
    ['Kelas 7A', 'Kelas 7B', 'Kelas 10A', 'Tanpa Kelas']
  );
  assert.deepEqual(
    grouped[0]?.items.map((i) => i.nama_santri),
    ['Ahsan', 'Ammar']
  );

  const only7A = filterSantriByKelasAndQuery(rows, 'kelas 7a', 'ahsan');
  assert.equal(only7A.length, 1);
  assert.equal(only7A[0]?.id, 4);
});

test('validasi format PIN Wali Santri hanya menerima tepat 6 digit angka', () => {
  assert.equal(isValidSixDigitPin('123456'), true);
  assert.equal(isValidSixDigitPin('004819'), true);
  assert.equal(isValidSixDigitPin('12345'), false);
  assert.equal(isValidSixDigitPin('1234567'), false);
  assert.equal(isValidSixDigitPin('12345a'), false);
  assert.equal(isValidSixDigitPin('12 345'), false);
});

test('pembayaran penuh melunasi seluruh sisa tagihan dan mengubah status menjadi lunas', () => {
  const res = computeBillStateAfterVerifiedPayment({
    nominalTagihan: 1500000,
    sisaNominal: 1500000,
    nominalBayar: 1500000,
  });
  assert.equal(res.ok, true);
  assert.equal(res.sisaBaru, 0);
  assert.equal(res.statusLunas, 'lunas');
});

test('pembayaran sebagian bertahap menghitung sisa Rp350.000 lalu lunas pada tahap kedua', () => {
  // Tahap 1: Tagihan 1.500.000 dibayar 1.150.000 -> sisa 350.000 (Belum Lunas / sebagian)
  const stage1 = computeBillStateAfterVerifiedPayment({
    nominalTagihan: 1500000,
    sisaNominal: 1500000,
    nominalBayar: 1150000,
  });
  assert.equal(stage1.ok, true);
  assert.equal(stage1.sisaBaru, 350000);
  assert.equal(stage1.statusLunas, 'sebagian');

  // Tahap 2: Pelunasan sisa 350.000 -> sisa 0 (lunas)
  const stage2 = computeBillStateAfterVerifiedPayment({
    nominalTagihan: 1500000,
    sisaNominal: stage1.sisaBaru ?? 0,
    nominalBayar: 350000,
  });
  assert.equal(stage2.ok, true);
  assert.equal(stage2.sisaBaru, 0);
  assert.equal(stage2.statusLunas, 'lunas');
});

test('validasi nominal menolak pembayaran melebihi sisa tagihan, nominal nol/negatif, dan melebihi sisa antrean menunggu verifikasi', () => {
  const overFull = validatePaymentNominalAgainstRemaining({
    nominal: 1600000,
    sisaNominal: 1500000,
  });
  assert.equal(overFull.ok, false);
  assert.match(overFull.error ?? '', /melebihi sisa tagihan/i);

  const overPartial = validatePaymentNominalAgainstRemaining({
    nominal: 400000,
    sisaNominal: 350000,
  });
  assert.equal(overPartial.ok, false);
  assert.match(overPartial.error ?? '', /melebihi sisa tagihan/i);

  const zeroOrNeg = validatePaymentNominalAgainstRemaining({
    nominal: 0,
    sisaNominal: 350000,
  });
  assert.equal(zeroOrNeg.ok, false);

  // Sisa tagihan Rp1.500.000, sudah ada Rp1.150.000 menunggu verifikasi -> maksimal pengajuan baru Rp350.000
  const overPending = validatePaymentNominalAgainstRemaining({
    nominal: 400000,
    sisaNominal: 1500000,
    pendingNominal: 1150000,
  });
  assert.equal(overPending.ok, false);
  assert.equal(overPending.availableRemaining, 350000);
  assert.match(overPending.error ?? '', /menunggu verifikasi/i);

  const okWithinRemaining = validatePaymentNominalAgainstRemaining({
    nominal: 350000,
    sisaNominal: 1500000,
    pendingNominal: 1150000,
  });
  assert.equal(okWithinRemaining.ok, true);
});

test('verifikasi Admin: persetujuan mengurangi sisa tagihan, penolakan tidak mengurangi sisa, dan anti double-verify', () => {
  // Setujui pembayaran tahap 1 -> sah, sisa menjadi 350.000
  const approved = applyPaymentVerificationDecision({
    currentStatus: 'menunggu_verifikasi',
    nominalBayar: 1150000,
    nominalTagihan: 1500000,
    sisaNominal: 1500000,
    decision: 'sah',
  });
  assert.equal(approved.ok, true);
  assert.equal(approved.nextPaymentStatus, 'sah');
  assert.equal(approved.nextSisaNominal, 350000);
  assert.equal(approved.nextStatusLunas, 'sebagian');

  // Tolak wajib alasan minimal 3 karakter
  const missingReason = applyPaymentVerificationDecision({
    currentStatus: 'menunggu_verifikasi',
    nominalBayar: 350000,
    nominalTagihan: 1500000,
    sisaNominal: 350000,
    decision: 'ditolak',
    alasanPenolakan: 'no',
  });
  assert.equal(missingReason.ok, false);
  assert.match(missingReason.error ?? '', /alasan penolakan/i);

  // Tolak sah -> status ditolak, sisa tetap 350.000 (tidak dihitung)
  const rejected = applyPaymentVerificationDecision({
    currentStatus: 'menunggu_verifikasi',
    nominalBayar: 350000,
    nominalTagihan: 1500000,
    sisaNominal: 350000,
    decision: 'ditolak',
    alasanPenolakan: 'Nominal pada mutasi rekening BSI belum masuk',
  });
  assert.equal(rejected.ok, true);
  assert.equal(rejected.nextPaymentStatus, 'ditolak');
  assert.equal(rejected.nextSisaNominal, 350000);
  assert.equal(rejected.nextStatusLunas, 'sebagian');

  // Anti double-verify jika status bukan menunggu_verifikasi
  const doubleVerify = applyPaymentVerificationDecision({
    currentStatus: 'sah',
    nominalBayar: 350000,
    nominalTagihan: 1500000,
    sisaNominal: 350000,
    decision: 'sah',
  });
  assert.equal(doubleVerify.ok, false);
  assert.match(doubleVerify.error ?? '', /sudah diproses/i);
});

test('pembayaran menunggu_verifikasi dan ditolak tidak dihitung ke realisasi atau grafik pembayaran sah', () => {
  const series = buildMonthlyPaymentArrearsSeries(
    [
      { nominal: 1150000, tanggal_bayar: '2026-11-10', status_verifikasi: 'sah' },
      { nominal: 350000, tanggal_bayar: '2026-11-11', status_verifikasi: 'menunggu_verifikasi' },
      { nominal: 500000, tanggal_bayar: '2026-11-12', status_verifikasi: 'ditolak' },
    ],
    [{ sisa_nominal: 350000, batas_pembayaran: '2026-11-25', status_lunas: 'sebagian' }],
    2,
    new Date('2026-11-15T00:00:00')
  );
  assert.equal(series[1]?.pembayaran, 1150000);

  const progress = calculateWaliPaymentProgress({
    tunggakanAnak: [
      { nominal_tagihan: 1500000, sisa_nominal: 350000, status_lunas: 'sebagian' },
    ],
    pembayaranAnak: [
      { nominal: 1150000, status_verifikasi: 'sah' },
      { nominal: 350000, status_verifikasi: 'menunggu_verifikasi' },
      { nominal: 350000, status_verifikasi: 'ditolak' },
    ],
  });
  assert.equal(progress.totalPaid, 1150000);
  assert.equal(progress.totalOutstanding, 350000);
  assert.equal(progress.paidPercent, 77);

  assert.equal(isBsiMethod('Transfer BSI'), true);
  assert.equal(isBsiMethod('Virtual Account BSI'), true);
  assert.equal(isBsiMethod('Tunai'), false);
  assert.equal(getStatusVerifikasiLabel('menunggu_verifikasi'), 'Menunggu Verifikasi');
});

test('validasi upload bukti transfer memeriksa magic bytes file asli (JPG/PNG/WEBP/PDF)', () => {
  const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
  assert.equal(detectProofMagicType(validPng)?.ext, 'png');
  const parsedPng = parseProofUploadPayload({
    fileBase64: `data:image/png;base64,${validPng.toString('base64')}`,
  });
  assert.equal(parsedPng.ok, true);

  const validJpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  assert.equal(detectProofMagicType(validJpg)?.ext, 'jpg');

  const validPdf = Buffer.from('%PDF-1.4\n%fake-content');
  assert.equal(detectProofMagicType(validPdf)?.ext, 'pdf');

  // File teks / skrip HTML yang menyamar
  const spoofedHtml = Buffer.from('<html><script>alert(1)</script></html>');
  const parsedBad = parseProofUploadPayload({
    fileBase64: spoofedHtml.toString('base64'),
  });
  assert.equal(parsedBad.ok, false);

  const emptyPayload = parseProofUploadPayload({ fileBase64: '' });
  assert.equal(emptyPayload.ok, false);
});

test('notifikasi Admin & Wali menampilkan status pengajuan pembayaran menunggu_verifikasi dan Transfer BSI', () => {
  const adminNotifs = buildAdminPriorityNotifications({
    referenceDate: '2026-12-01',
    tunggakan: [],
    pengumuman: [],
    pembayaran: [
      {
        id: 501,
        santri_id: 10,
        nama_santri: 'Ahmad Fauzan',
        jenis_pembayaran: 'Pembayaran 4 Bulanan',
        metode_pembayaran: 'Transfer BSI',
        nominal: 1150000,
        tanggal_bayar: '2026-11-30',
        status_verifikasi: 'menunggu_verifikasi',
        alasan_penolakan: null,
        created_at: '2026-11-30T11:00:00Z',
      },
    ],
  });
  assert.equal(adminNotifs[0]?.category, 'Verifikasi Pembayaran');
  assert.equal(adminNotifs[0]?.priority, 1);

  const waliNotifs = buildWaliLoginNotifications({
    referenceDate: '2026-12-01',
    pengumuman: [],
    pembayaran: [
      {
        id: 501,
        nama_santri: 'Ahmad Fauzan',
        jenis_pembayaran: 'Pembayaran 4 Bulanan',
        metode_pembayaran: 'Transfer BSI',
        nominal: 1150000,
        tanggal_bayar: '2026-11-30',
        status_verifikasi: 'menunggu_verifikasi',
        alasan_penolakan: null,
        created_at: '2026-11-30T11:00:00Z',
      },
    ],
  });
  assert.equal(waliNotifs[0]?.badgeLabel, 'Menunggu Verifikasi');
});

test('endpoint pembayaran, rekening BSI, verifikasi Admin, dan bukti transfer menolak akses tanpa token autentikasi (401)', async () => {
  const app = createApiApp();
  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    const checks = await Promise.all([
      fetch(`${baseUrl}/api/supabase/payment-settings`),
      fetch(`${baseUrl}/api/supabase/admin/payment-settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nama_bank: 'BSI',
          nomor_rekening: '7123456789',
          atas_nama: 'Pondok',
        }),
      }),
      fetch(`${baseUrl}/api/supabase/wali/pembayaran`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          santri_id: 1,
          tunggakan_id: 1,
          metode_pembayaran: 'Transfer BSI',
          nominal: 100000,
        }),
      }),
      fetch(`${baseUrl}/api/supabase/admin/pembayaran/1/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: 'sah' }),
      }),
      fetch(`${baseUrl}/api/supabase/pembayaran/1/proof-url`),
    ]);

    for (const res of checks) {
      assert.equal(res.status, 401);
    }
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
});

test('isApproachingDueDate mendeteksi tagihan belum lunas 0-7 hari ke depan tanpa memasukkan lunas/terlambat', () => {
  assert.equal(
    isApproachingDueDate(
      { status_lunas: 'belum_lunas', sisa_nominal: 350000, batas_pembayaran: '2026-12-20' },
      '2026-12-15'
    ),
    true
  );
  assert.equal(
    isApproachingDueDate(
      { status_lunas: 'belum_lunas', sisa_nominal: 350000, batas_pembayaran: '2026-12-15' },
      '2026-12-15'
    ),
    true
  );
  assert.equal(
    isApproachingDueDate(
      { status_lunas: 'belum_lunas', sisa_nominal: 350000, batas_pembayaran: '2026-12-25' },
      '2026-12-15'
    ),
    false
  );
  assert.equal(
    isApproachingDueDate(
      { status_lunas: 'belum_lunas', sisa_nominal: 350000, batas_pembayaran: '2026-12-14' },
      '2026-12-15'
    ),
    false
  );
  assert.equal(
    isApproachingDueDate(
      { status_lunas: 'lunas', sisa_nominal: 0, batas_pembayaran: '2026-12-16' },
      '2026-12-15'
    ),
    false
  );
});

test('notifikasi Admin mencakup Wali baru terdaftar, pengajuan wali, verifikasi pembayaran, jatuh tempo, lewat tempo, dan pembayaran ditolak', () => {
  const adminNotifs = buildAdminPriorityNotifications({
    referenceDate: '2026-12-15',
    waliProfiles: [
      {
        id: 'wali-u-1',
        nama_lengkap: 'Ibu Siti Aminah',
        username: 'siti.aminah',
        no_wa: '081234567890',
        role: 'wali_santri',
        created_at: '2026-12-15T03:00:00Z',
      },
    ],
    waliRequests: [
      {
        id: 71,
        status: 'menunggu',
        nomor_induk_input: '20240101',
        created_at: '2026-12-15T04:00:00Z',
        wali: {
          id: 'wali-u-1',
          nama_lengkap: 'Ibu Siti Aminah',
          username: 'siti.aminah',
          email: 'siti@example.com',
          no_wa: '081234567890',
        },
        santri: {
          id: 10,
          nomor_induk: '20240101',
          nama_santri: 'Ahmad Fauzan',
          kelas: '7A',
          nama_wali: 'Ibu Siti Aminah',
          no_wa_wali: '081234567890',
          wali_user_id: 'wali-u-1',
        },
      },
    ],
    tunggakan: [
      {
        id: 1,
        santri_id: 10,
        nama_santri: 'Ahmad Fauzan',
        kelas: '7A',
        jenis_tagihan: 'Pembayaran 4 Bulanan',
        sisa_nominal: 350000,
        batas_pembayaran: '2026-12-10',
        status_lunas: 'belum_lunas',
        no_wa_wali: '081234567890',
        created_at: '2026-12-01T08:00:00Z',
        updated_at: '2026-12-11T08:00:00Z',
      },
      {
        id: 2,
        santri_id: 11,
        nama_santri: 'Bilal Hakim',
        kelas: '8B',
        jenis_tagihan: 'Daftar Ulang Tahunan',
        sisa_nominal: 500000,
        batas_pembayaran: '2026-12-19',
        status_lunas: 'belum_lunas',
        no_wa_wali: '081234567891',
        created_at: '2026-12-12T08:00:00Z',
        updated_at: '2026-12-12T08:00:00Z',
      },
      {
        id: 3,
        santri_id: 12,
        nama_santri: 'Zaidan Akbar',
        kelas: '9A',
        jenis_tagihan: 'Ujian',
        sisa_nominal: 200000,
        batas_pembayaran: '2026-12-28',
        status_lunas: 'belum_lunas',
        no_wa_wali: '123',
        created_at: '2026-12-13T08:00:00Z',
        updated_at: '2026-12-13T08:00:00Z',
      },
    ],
    pembayaran: [
      {
        id: 901,
        santri_id: 10,
        nama_santri: 'Ahmad Fauzan',
        jenis_pembayaran: 'Pembayaran 4 Bulanan',
        metode_pembayaran: 'Transfer BSI',
        nominal: 350000,
        tanggal_bayar: '2026-12-15',
        status_verifikasi: 'menunggu_verifikasi',
        alasan_penolakan: null,
        created_at: '2026-12-15T05:00:00Z',
      },
      {
        id: 902,
        santri_id: 11,
        nama_santri: 'Bilal Hakim',
        jenis_pembayaran: 'Daftar Ulang Tahunan',
        metode_pembayaran: 'Transfer BSI',
        nominal: 250000,
        tanggal_bayar: '2026-12-14',
        status_verifikasi: 'ditolak',
        alasan_penolakan: 'Bukti transfer buram',
        created_at: '2026-12-14T10:00:00Z',
      },
    ],
    pengumuman: [],
  });

  const categories = new Set(adminNotifs.map((n) => n.category));
  assert.ok(categories.has('Wali Baru Terdaftar'));
  assert.ok(categories.has('Pengajuan Wali'));
  assert.ok(categories.has('Verifikasi Pembayaran'));
  assert.ok(categories.has('Lewat Batas Bayar'));
  assert.ok(categories.has('Mendekati Jatuh Tempo'));
  assert.ok(categories.has('Kontak WA Tidak Valid'));
  assert.ok(categories.has('Pembayaran Ditolak'));

  const unifiedAdmin = mapAdminNotifsToUnified(adminNotifs);
  assert.equal(unifiedAdmin.every((n) => n.role === 'admin'), true);
});

test('notifikasi Wali Santri mencakup tagihan baru, mendekati tempo, lewat tempo, pembayaran sah/ditolak, pengumuman, dan tidak membocorkan antrean Admin', () => {
  const waliPending = buildWaliLoginNotifications({
    referenceDate: '2026-12-15',
    pengumuman: [
      {
        id: 'ann-1',
        judul: 'Libur Awal Ramadhan',
        isi: 'Kepulangan santri dimulai tanggal 20.',
        kategori: 'Informasi',
        tanggal: '2026-12-15',
        created_at: '2026-12-15T01:00:00Z',
      },
    ],
    tunggakan: [
      {
        id: 10,
        santri_id: 1,
        nama_santri: 'Ahmad Fauzan',
        jenis_tagihan: 'Pembayaran 4 Bulanan',
        keterangan: 'Tagihan bulan Januari',
        sisa_nominal: 400000,
        batas_pembayaran: '2026-12-29',
        status_lunas: 'belum_lunas',
        status_pengiriman: 'belum_dikirim',
        terakhir_dikirim: null,
        created_at: '2026-12-14T08:00:00Z',
        updated_at: '2026-12-14T08:00:00Z',
      },
      {
        id: 11,
        santri_id: 1,
        nama_santri: 'Ahmad Fauzan',
        jenis_tagihan: 'Daftar Ulang Tahunan',
        keterangan: 'Cicilan 2',
        sisa_nominal: 500000,
        batas_pembayaran: '2026-12-18',
        status_lunas: 'belum_lunas',
        status_pengiriman: 'terkirim',
        terakhir_dikirim: '2026-12-14',
        created_at: '2026-12-01T08:00:00Z',
        updated_at: '2026-12-14T08:00:00Z',
      },
      {
        id: 12,
        santri_id: 1,
        nama_santri: 'Ahmad Fauzan',
        jenis_tagihan: 'Ujian',
        keterangan: 'Tunggakan',
        sisa_nominal: 300000,
        batas_pembayaran: '2026-12-10',
        status_lunas: 'belum_lunas',
        status_pengiriman: 'terkirim',
        terakhir_dikirim: '2026-12-11',
        created_at: '2026-11-20T08:00:00Z',
        updated_at: '2026-12-11T08:00:00Z',
      },
    ],
    pembayaran: [
      {
        id: 301,
        santri_id: 1,
        nama_santri: 'Ahmad Fauzan',
        jenis_pembayaran: 'Pembayaran 4 Bulanan',
        metode_pembayaran: 'Transfer BSI',
        nominal: 400000,
        tanggal_bayar: '2026-12-15',
        status_verifikasi: 'sah',
        alasan_penolakan: null,
        created_at: '2026-12-15T02:00:00Z',
        diverifikasi_pada: '2026-12-15T03:00:00Z',
      },
      {
        id: 302,
        santri_id: 1,
        nama_santri: 'Ahmad Fauzan',
        jenis_pembayaran: 'Daftar Ulang Tahunan',
        metode_pembayaran: 'Transfer BSI',
        nominal: 250000,
        tanggal_bayar: '2026-12-15',
        status_verifikasi: 'ditolak',
        alasan_penolakan: 'Nominal transfer tidak sesuai',
        created_at: '2026-12-15T02:30:00Z',
        diverifikasi_pada: '2026-12-15T04:00:00Z',
      },
    ],
  });

  const badges = new Set(waliPending.map((n) => n.badgeLabel));
  assert.ok(badges.has('Tagihan Baru'));
  assert.ok(badges.has('Mendekati Jatuh Tempo'));
  assert.ok(badges.has('Lewat Batas Bayar'));
  assert.ok(badges.has('Pembayaran Diverifikasi'));
  assert.ok(badges.has('Pembayaran Ditolak'));

  // Perubahan status pembayaran menghasilkan ID berbeda agar muncul sebagai notifikasi baru belum dibaca
  const idSah = waliPending.find((n) => n.badgeLabel === 'Pembayaran Diverifikasi')?.id;
  const idDitolak = waliPending.find((n) => n.badgeLabel === 'Pembayaran Ditolak')?.id;
  assert.equal(idSah, 'wali-pay-301-sah');
  assert.equal(idDitolak, 'wali-pay-302-ditolak');

  // Pastikan kategori khusus Admin tidak pernah muncul pada daftar notifikasi Wali
  const forbiddenAdminCategories = new Set([
    'Pengajuan Wali',
    'Wali Baru Terdaftar',
    'Verifikasi Pembayaran',
    'Kontak WA Tidak Valid',
  ]);
  const unifiedWali = mapWaliNotifsToUnified(waliPending);
  assert.equal(
    unifiedWali.some((n) => forbiddenAdminCategories.has(n.category)),
    false
  );
  assert.equal(unifiedWali.every((n) => n.role === 'wali_santri'), true);

  // Hitung status baca & riwayat notifikasi tetap menyimpan item yang sudah dibaca
  const summary = computeNotificationReadSummary(unifiedWali, [idSah!]);
  assert.equal(summary.readItemsCount, 1);
  assert.equal(summary.unreadItemsCount, unifiedWali.length - 1);
  assert.equal(summary.readSet.has(idSah!), true);
});

test('validateNotificationIdsPayload memvalidasi array ID notifikasi dan menolak payload tidak valid', () => {
  assert.equal(validateNotificationIdsPayload(null).ok, false);
  assert.equal(validateNotificationIdsPayload([]).ok, false);
  assert.equal(validateNotificationIdsPayload(['   ', 123]).ok, false);

  const longId = 'x'.repeat(130);
  assert.equal(validateNotificationIdsPayload([longId]).ok, false);

  const valid = validateNotificationIdsPayload([
    ' wali-ann-1 ',
    'wali-ann-1',
    'wali-pay-301-sah',
  ]);
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.deepEqual(valid.ids, ['wali-ann-1', 'wali-pay-301-sah']);
  }
});

test('endpoint notifikasi menolak akses tanpa token autentikasi (401)', async () => {
  const app = createApiApp();
  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    const [getRes, postRes] = await Promise.all([
      fetch(`${baseUrl}/api/supabase/notifications`),
      fetch(`${baseUrl}/api/supabase/notifications/read`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notificationIds: ['wali-ann-1'] }),
      }),
    ]);

    assert.equal(getRes.status, 401);
    assert.equal(postRes.status, 401);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
});

test('helper keypad PIN (appendPinDigit & removeLastPinDigit) membatasi tepat 6 digit angka', () => {
  let pin = '';
  for (const ch of ['1', '2', 'a', '3', '4', '5', '6', '7']) {
    pin = appendPinDigit(pin, ch);
  }
  assert.equal(pin, '123456');
  assert.equal(isValidSixDigitPin(pin), true);

  pin = removeLastPinDigit(pin);
  assert.equal(pin, '12345');
  assert.equal(removeLastPinDigit(''), '');
});

test('penyimpanan pengenalan perangkat hanya mencatat akun wali_santri tanpa PIN dan dapat dihapus saat ganti akun', () => {
  const backing = new Map<string, string>();
  const mockStorage: StorageLike = {
    getItem: (k) => backing.get(k) ?? null,
    setItem: (k, v) => {
      backing.set(k, v);
    },
    removeItem: (k) => {
      backing.delete(k);
    },
  };

  assert.equal(readRecognizedWaliDevice(mockStorage), null);

  // Admin tidak pernah dicatat sebagai perangkat Wali Santri
  const adminAttempt = saveRecognizedWaliDevice(
    {
      id: 'adm-1',
      role: 'admin',
      nama_lengkap: 'Ust. Admin',
      username: 'admin',
      email: 'admin@pondok.id',
    },
    mockStorage
  );
  assert.equal(adminAttempt, null);
  assert.equal(readRecognizedWaliDevice(mockStorage), null);

  // Wali Santri yang sudah membuat PIN dicatat tanpa menyimpan PIN
  const saved = saveRecognizedWaliDevice(
    {
      id: 'wali-1',
      role: 'wali_santri',
      nama_lengkap: 'Ibu Siti Aminah',
      username: 'siti.aminah',
      email: 'siti@gmail.com',
    },
    mockStorage
  );
  assert.ok(saved);
  const rawStored = backing.get(RECOGNIZED_WALI_DEVICE_STORAGE_KEY) ?? '';
  assert.equal(rawStored.includes('pin'), false);

  const readBack = readRecognizedWaliDevice(mockStorage);
  assert.equal(readBack?.userId, 'wali-1');
  assert.equal(readBack?.nama_lengkap, 'Ibu Siti Aminah');
  assert.equal(readBack?.identifier, 'siti@gmail.com');

  clearRecognizedWaliDevice(mockStorage);
  assert.equal(readRecognizedWaliDevice(mockStorage), null);
});

test('normalisasi nomor WhatsApp wali santri ke E.164 tanpa tanda +', () => {
  assert.deepEqual(normalizeIndonesianWhatsAppE164('0812-3456-7890'), {
    ok: true,
    e164Digits: '6281234567890',
  });
  assert.deepEqual(normalizeIndonesianWhatsAppE164('+62 857 1122 3344'), {
    ok: true,
    e164Digits: '6285711223344',
  });
  assert.equal(normalizeIndonesianWhatsAppE164('0215551234').ok, false);
  assert.equal(normalizeIndonesianWhatsAppE164('').ok, false);
  assert.equal(normalizeIndonesianWhatsAppE164('08123').ok, false);
});

test('idempotency key & payload template Utility Meta memuat nama santri, kelas, nominal, dan jatuh tempo', () => {
  const keyA = buildWhatsAppReminderIdempotencyKey({
    tunggakanId: 42,
    tipePesan: 'informasi_bulanan',
    dateIso: '2026-12-15',
  });
  const keyB = buildWhatsAppReminderIdempotencyKey({
    tunggakanId: 42,
    tipePesan: 'informasi_bulanan',
    dateIso: '2026-12-15',
  });
  const keyRetry = buildWhatsAppReminderIdempotencyKey({
    tunggakanId: 42,
    tipePesan: 'informasi_bulanan',
    dateIso: '2026-12-15',
    retryToken: '101',
  });
  assert.equal(keyA, keyB);
  assert.notEqual(keyA, keyRetry);

  const built = buildReminderTemplatePayload({
    templateName: 'pengingat_tagihan_santri',
    templateLanguage: 'id',
    toDigits: '6281234567890',
    namaWali: 'Bpk. Ahmad',
    namaSantri: 'Muhammad Zaid',
    kelas: 'Kelas 7A',
    jenisTagihan: 'Pembayaran 4 Bulanan',
    nominalTagihan: 350000,
    batasPembayaran: '2026-12-20',
    tipePesan: 'pengingat_otomatis',
  });

  assert.equal(built.graphPayload.messaging_product, 'whatsapp');
  assert.equal(built.graphPayload.type, 'template');
  assert.equal(built.graphPayload.to, '6281234567890');
  assert.equal(built.graphPayload.template.name, 'pengingat_tagihan_santri');
  assert.equal(built.graphPayload.template.language.code, 'id');
  assert.equal(built.graphPayload.template.components[0]?.parameters.length, 5);
  assert.match(built.previewText, /Muhammad Zaid \(Kelas 7A\)/);
  assert.match(built.previewText, /350\.000/);
  assert.match(built.previewText, /20 Des 2026/);
});

test('verifikasi HMAC-SHA256 X-Hub-Signature-256 dan ekstraksi status webhook Meta', () => {
  const appSecret = 'meta-test-secret-key-123';
  const payloadObj = {
    object: 'whatsapp_business_account',
    entry: [
      {
        id: '11223344',
        changes: [
          {
            field: 'messages',
            value: {
              statuses: [
                {
                  id: 'wamid.HBgNNjI4MTIzNDU2Nzg5MAUCABEYEkE=',
                  status: 'delivered',
                  timestamp: '1765780000',
                  recipient_id: '6281234567890',
                },
                {
                  id: 'wamid.FAILED_MSG_2',
                  status: 'failed',
                  timestamp: '1765780010',
                  recipient_id: '6281234567899',
                  errors: [
                    {
                      code: 131026,
                      title: 'Message undeliverable',
                      error_data: { details: 'Recipient not on WhatsApp' },
                    },
                  ],
                },
              ],
            },
          },
        ],
      },
    ],
  };

  const rawBuf = Buffer.from(JSON.stringify(payloadObj), 'utf8');
  const validSig = `sha256=${crypto
    .createHmac('sha256', appSecret)
    .update(rawBuf)
    .digest('hex')}`;

  assert.equal(verifyMetaWebhookSignature(rawBuf, validSig, appSecret), true);
  assert.equal(
    verifyMetaWebhookSignature(rawBuf, `${validSig.slice(0, -2)}00`, appSecret),
    false
  );
  assert.equal(
    verifyMetaWebhookSignature(Buffer.from('tampered'), validSig, appSecret),
    false
  );
  assert.equal(verifyMetaWebhookSignature(rawBuf, undefined, appSecret), false);

  const updates = extractWebhookStatusUpdates(payloadObj);
  assert.equal(updates.length, 2);
  assert.equal(updates[0]?.status, 'delivered');
  assert.equal(updates[1]?.status, 'failed');
  assert.equal(updates[1]?.errorCode, '131026');
  assert.match(updates[1]?.errorMessage ?? '', /131026/);

  // Urutan status monotonik tidak boleh turun dari read kembali ke sent
  assert.equal(resolveNextDeliveryStatus('read', 'sent'), 'read');
  assert.equal(resolveNextDeliveryStatus('sent', 'delivered'), 'delivered');
  assert.equal(resolveNextDeliveryStatus('sent', 'failed'), 'failed');
});

test('pengiriman Cloud API tanpa secret menolak dengan jujur dan tidak mengembalikan wamid palsu', async () => {
  const prevToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const prevPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  delete process.env.WHATSAPP_ACCESS_TOKEN;
  delete process.env.WHATSAPP_PHONE_NUMBER_ID;

  try {
    const cfg = getWhatsAppIntegrationConfig('https://rania.example.com');
    assert.equal(cfg.readyToSend, false);
    assert.equal(cfg.webhookCallbackUrl, 'https://rania.example.com/api/whatsapp/webhook');

    const built = buildReminderTemplatePayload({
      toDigits: '6281234567890',
      namaSantri: 'Zaid',
      kelas: '7A',
      jenisTagihan: 'Syahriah',
      nominalTagihan: 500000,
      batasPembayaran: '2026-12-25',
      tipePesan: 'informasi_bulanan',
    });

    const sendRes = await sendWhatsAppTemplateMessage(built.graphPayload);
    assert.equal(sendRes.ok, false);
    if (!sendRes.ok) {
      assert.equal(sendRes.errorCode, 'MISSING_SECRETS');
    }
  } finally {
    if (prevToken !== undefined) process.env.WHATSAPP_ACCESS_TOKEN = prevToken;
    if (prevPhoneId !== undefined) process.env.WHATSAPP_PHONE_NUMBER_ID = prevPhoneId;
  }
});

test('endpoint webhook Meta dan admin WhatsApp memvalidasi token, HMAC signature, dan akses Bearer Admin', async () => {
  const prevVerify = process.env.WHATSAPP_VERIFY_TOKEN;
  const prevSecret = process.env.WHATSAPP_APP_SECRET;
  process.env.WHATSAPP_VERIFY_TOKEN = 'verify-token-rania-test';
  process.env.WHATSAPP_APP_SECRET = 'app-secret-rania-test';

  const app = createApiApp();
  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    // 1. Challenge verification GET /api/whatsapp/webhook
    const badChallenge = await fetch(
      `${baseUrl}/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=salah&hub.challenge=991122`
    );
    assert.equal(badChallenge.status, 403);

    const okChallenge = await fetch(
      `${baseUrl}/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=verify-token-rania-test&hub.challenge=991122`
    );
    assert.equal(okChallenge.status, 200);
    assert.equal(await okChallenge.text(), '991122');

    // 2. Signature protection POST /api/whatsapp/webhook
    const bodyStr = JSON.stringify({ object: 'whatsapp_business_account', entry: [] });
    const badWebhookPost = await fetch(`${baseUrl}/api/whatsapp/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-hub-signature-256': 'sha256=0000000000000000000000000000000000000000000000000000000000000000',
      },
      body: bodyStr,
    });
    assert.equal(badWebhookPost.status, 401);

    const goodSig = `sha256=${crypto
      .createHmac('sha256', 'app-secret-rania-test')
      .update(bodyStr)
      .digest('hex')}`;
    const okWebhookPost = await fetch(`${baseUrl}/api/whatsapp/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-hub-signature-256': goodSig,
      },
      body: bodyStr,
    });
    assert.equal(okWebhookPost.status, 200);

    // 3. Admin endpoints reject unauthenticated requests (401)
    const [statusUnauth, enqueueUnauth, processUnauth, settingsUnauth] =
      await Promise.all([
        fetch(`${baseUrl}/api/supabase/admin/whatsapp/status`),
        fetch(`${baseUrl}/api/supabase/admin/whatsapp/enqueue`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tunggakan_ids: [1], opt_in_confirmed: true }),
        }),
        fetch(`${baseUrl}/api/supabase/admin/whatsapp/process-queue`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        }),
        fetch(`${baseUrl}/api/supabase/admin/whatsapp/settings`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ template_name: 'test_tpl' }),
        }),
      ]);

    assert.equal(statusUnauth.status, 401);
    assert.equal(enqueueUnauth.status, 401);
    assert.equal(processUnauth.status, 401);
    assert.equal(settingsUnauth.status, 401);
  } finally {
    if (prevVerify === undefined) delete process.env.WHATSAPP_VERIFY_TOKEN;
    else process.env.WHATSAPP_VERIFY_TOKEN = prevVerify;
    if (prevSecret === undefined) delete process.env.WHATSAPP_APP_SECRET;
    else process.env.WHATSAPP_APP_SECRET = prevSecret;

    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
});

test('token dan secret Meta WhatsApp tidak pernah muncul di kode frontend src/', () => {
  const srcRoot = path.resolve(process.cwd(), 'src');
  const walk = (dir: string): string[] => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    return entries.flatMap((entry) => {
      const full = path.join(dir, entry.name);
      return entry.isDirectory() ? walk(full) : [full];
    });
  };

  const clientFiles = walk(srcRoot).filter(
    (f) => !f.endsWith('.test.ts') && (f.endsWith('.ts') || f.endsWith('.tsx'))
  );

  for (const file of clientFiles) {
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(
      content.includes('VITE_WHATSAPP_ACCESS_TOKEN') ||
        content.includes('VITE_WHATSAPP_APP_SECRET') ||
        content.includes('graph.facebook.com'),
      false,
      `File frontend ${file} tidak boleh mengakses token/Graph API Meta secara langsung`
    );
  }
});



