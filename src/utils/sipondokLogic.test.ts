import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAdminActivityTimeline,
  buildAdminPriorityNotifications,
  buildMonthlyPaymentArrearsSeries,
  buildMonthlySavingsSeries,
  buildSantriDistribution,
  buildWaliLoginNotifications,
  calculateNewSavingsBalance,
  calculateWaliPaymentProgress,
  extractSortedKelasOptions,
  filterSantriByKelasAndQuery,
  formatWaktuIndonesia,
  groupSantriByKelas,
  isNomorIndukUnique,
  isPastDueDate,
  isValidSixDigitPin,
  isValidWhatsAppContact,
  searchSantri,
} from './sipondokLogic';
import {
  buildAvatarStoragePath,
  isDirectImageUrl,
  validateProfilePhotoFile,
} from '../services/profileStorage';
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
