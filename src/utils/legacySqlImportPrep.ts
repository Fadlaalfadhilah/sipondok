export type LegacyTableName =
  | 'users'
  | 'santri'
  | 'data_tunggakan'
  | 'data_pembayaran'
  | 'data_tabungan'
  | 'log_pengiriman_tunggakan';

export interface LegacySqlInspectionSummary {
  hasInsertData: boolean;
  isSchemaTemplateOnly: boolean;
  detectedTables: string[];
  rowCounts: Record<LegacyTableName, number>;
  duplicateCountsInFile: Record<LegacyTableName, number>;
  warnings: string[];
}

export interface LegacyImportBundle {
  summary: LegacySqlInspectionSummary;
  legacyUsers: Array<{
    legacyId: number;
    nama_lengkap: string;
    username: string;
    no_wa: string | null;
    role: 'admin' | 'wali_santri';
  }>;
  postgresImportSql: string;
}

const DEFAULT_LEGACY_COLUMNS: Record<LegacyTableName, string[]> = {
  users: [
    'id',
    'nama_lengkap',
    'username',
    'no_wa',
    'password_hash',
    'role',
    'created_at',
    'updated_at',
  ],
  santri: [
    'id',
    'nomor_induk',
    'nama_santri',
    'kelas',
    'nama_wali',
    'no_wa_wali',
    'wali_user_id',
    'saldo_tabungan',
    'status_aktif',
    'created_at',
    'updated_at',
  ],
  data_tunggakan: [
    'id',
    'santri_id',
    'jenis_tagihan',
    'keterangan',
    'nominal_tagihan',
    'sisa_nominal',
    'batas_pembayaran',
    'status_lunas',
    'status_pengiriman',
    'terakhir_dikirim',
    'created_at',
    'updated_at',
  ],
  data_pembayaran: [
    'id',
    'nomor_kuitansi',
    'santri_id',
    'tunggakan_id',
    'jenis_pembayaran',
    'metode_pembayaran',
    'nominal',
    'tanggal_bayar',
    'status_verifikasi',
    'alasan_penolakan',
    'dicatat_oleh',
    'created_at',
  ],
  data_tabungan: [
    'id',
    'santri_id',
    'jenis_transaksi',
    'nominal',
    'saldo_sebelumnya',
    'saldo_baru',
    'tanggal_transaksi',
    'keterangan',
    'dicatat_oleh',
  ],
  log_pengiriman_tunggakan: [
    'id',
    'tunggakan_id',
    'santri_id',
    'no_wa_tujuan',
    'tipe_pesan',
    'isi_pesan',
    'status_kirim',
    'catatan_error',
    'dikirim_pada',
  ],
};

function isLegacyTableName(name: string): name is LegacyTableName {
  return Object.prototype.hasOwnProperty.call(DEFAULT_LEGACY_COLUMNS, name);
}

function unescapeSqlString(raw: string): string {
  let out = '';
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === '\\' && i + 1 < raw.length) {
      const next = raw[i + 1];
      if (next === 'n') out += '\n';
      else if (next === 'r') out += '\r';
      else if (next === 't') out += '\t';
      else if (next === '0') out += '\0';
      else out += next;
      i += 1;
    } else if (ch === "'" && raw[i + 1] === "'") {
      out += "'";
      i += 1;
    } else {
      out += ch;
    }
  }
  return out;
}

function parseSqlTuples(valuesBody: string): Array<Array<string | number | null>> {
  const rows: Array<Array<string | number | null>> = [];
  let i = 0;
  const len = valuesBody.length;

  while (i < len) {
    while (i < len && /[\s,]/.test(valuesBody[i])) i += 1;
    if (i >= len || valuesBody[i] === ';') break;
    if (valuesBody[i] !== '(') {
      i += 1;
      continue;
    }

    i += 1; // skip '('
    const row: Array<string | number | null> = [];

    while (i < len) {
      while (i < len && /\s/.test(valuesBody[i])) i += 1;
      if (i >= len) break;

      if (valuesBody[i] === ')') {
        i += 1;
        break;
      }

      if (valuesBody[i] === "'") {
        i += 1;
        let token = '';
        while (i < len) {
          const c = valuesBody[i];
          if (c === '\\' && i + 1 < len) {
            token += c + valuesBody[i + 1];
            i += 2;
          } else if (c === "'" && valuesBody[i + 1] === "'") {
            token += "''";
            i += 2;
          } else if (c === "'") {
            i += 1;
            break;
          } else {
            token += c;
            i += 1;
          }
        }
        row.push(unescapeSqlString(token));
      } else {
        let token = '';
        while (i < len && valuesBody[i] !== ',' && valuesBody[i] !== ')') {
          token += valuesBody[i];
          i += 1;
        }
        const trimmed = token.trim();
        if (/^null$/i.test(trimmed) || trimmed === '') {
          row.push(null);
        } else if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
          row.push(Number(trimmed));
        } else {
          row.push(trimmed);
        }
      }

      while (i < len && /\s/.test(valuesBody[i])) i += 1;
      if (valuesBody[i] === ',') {
        i += 1;
      } else if (valuesBody[i] === ')') {
        i += 1;
        break;
      }
    }

    rows.push(row);
  }

  return rows;
}

function sqlLiteral(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') {
    return Number.isFinite(val) ? String(val) : 'NULL';
  }
  return `'${String(val).replace(/'/g, "''")}'`;
}

function normalizeDateOnly(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return '1970-01-01';
  const text = String(val).trim();
  const match = text.match(/^\d{4}-\d{2}-\d{2}/);
  return match ? match[0] : '1970-01-01';
}

export function prepareLegacyMysqlImport(sqlText: string): LegacyImportBundle {
  const detectedTables = Array.from(
    sqlText.matchAll(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?`?([a-zA-Z0-9_]+)`?/gi)
  ).map((m) => m[1].toLowerCase());

  const parsedRows: Record<LegacyTableName, Array<Record<string, string | number | null>>> = {
    users: [],
    santri: [],
    data_tunggakan: [],
    data_pembayaran: [],
    data_tabungan: [],
    log_pengiriman_tunggakan: [],
  };

  const insertRegex =
    /INSERT\s+(?:IGNORE\s+)?INTO\s+(?:`?[a-zA-Z0-9_]+`?\.)?`?([a-zA-Z0-9_]+)`?\s*(?:\(([^)]+)\))?\s*VALUES\s*([\s\S]*?);/gi;

  for (const match of sqlText.matchAll(insertRegex)) {
    const tableName = match[1].toLowerCase();
    if (!isLegacyTableName(tableName)) continue;

    const cols = match[2]
      ? match[2]
          .split(',')
          .map((c) => c.trim().replace(/^`|`$/g, '').toLowerCase())
      : DEFAULT_LEGACY_COLUMNS[tableName];

    const tuples = parseSqlTuples(match[3]);
    for (const tuple of tuples) {
      const record: Record<string, string | number | null> = {};
      cols.forEach((col, idx) => {
        record[col] = idx < tuple.length ? tuple[idx] : null;
      });
      parsedRows[tableName].push(record);
    }
  }

  const duplicateCountsInFile: Record<LegacyTableName, number> = {
    users: 0,
    santri: 0,
    data_tunggakan: 0,
    data_pembayaran: 0,
    data_tabungan: 0,
    log_pengiriman_tunggakan: 0,
  };

  // 1. Deduplicate users by lowercase username
  const legacyUsers: LegacyImportBundle['legacyUsers'] = [];
  const legacyUserIdToUsername = new Map<number, string>();
  const seenUsernames = new Set<string>();
  for (const row of parsedRows.users) {
    const legacyId = Number(row.id);
    const username = String(row.username ?? '').trim().toLowerCase();
    if (!username) continue;
    if (seenUsernames.has(username)) {
      duplicateCountsInFile.users += 1;
      continue;
    }
    seenUsernames.add(username);
    legacyUserIdToUsername.set(legacyId, username);
    legacyUsers.push({
      legacyId,
      nama_lengkap: String(row.nama_lengkap ?? username).trim(),
      username,
      no_wa: row.no_wa ? String(row.no_wa).trim() : null,
      role: row.role === 'admin' ? 'admin' : 'wali_santri',
    });
  }

  // 2. Deduplicate santri by nomor_induk
  const santriRows: Array<Record<string, string | number | null>> = [];
  const legacySantriIdToNis = new Map<number, string>();
  const seenNis = new Set<string>();
  for (const row of parsedRows.santri) {
    const legacyId = Number(row.id);
    const nis = String(row.nomor_induk ?? '').trim();
    if (!nis) continue;
    if (seenNis.has(nis)) {
      duplicateCountsInFile.santri += 1;
      continue;
    }
    seenNis.add(nis);
    legacySantriIdToNis.set(legacyId, nis);
    santriRows.push(row);
  }

  // 3. Deduplicate data_tunggakan by natural key
  const tunggakanRows: Array<Record<string, string | number | null>> = [];
  const legacyTunggakanIdToKey = new Map<
    number,
    { nis: string; jenis: string; ket: string; batas: string; nominal: number }
  >();
  const seenTunggakan = new Set<string>();
  for (const row of parsedRows.data_tunggakan) {
    const legacyId = Number(row.id);
    const nis = legacySantriIdToNis.get(Number(row.santri_id));
    if (!nis) continue;
    const jenis = String(row.jenis_tagihan ?? 'Lainnya').trim();
    const ket = String(row.keterangan ?? '').trim();
    const batas = normalizeDateOnly(row.batas_pembayaran);
    const nominal = Number(row.nominal_tagihan ?? 0);
    const key = `${nis}|${jenis}|${ket}|${batas}|${nominal}`;
    if (seenTunggakan.has(key)) {
      duplicateCountsInFile.data_tunggakan += 1;
      continue;
    }
    seenTunggakan.add(key);
    legacyTunggakanIdToKey.set(legacyId, { nis, jenis, ket, batas, nominal });
    tunggakanRows.push(row);
  }

  // 4. Deduplicate data_pembayaran by nomor_kuitansi
  const pembayaranRows: Array<Record<string, string | number | null>> = [];
  const seenKuitansi = new Set<string>();
  for (const row of parsedRows.data_pembayaran) {
    const kuitansi = String(row.nomor_kuitansi ?? '').trim();
    if (!kuitansi) continue;
    if (seenKuitansi.has(kuitansi)) {
      duplicateCountsInFile.data_pembayaran += 1;
      continue;
    }
    seenKuitansi.add(kuitansi);
    pembayaranRows.push(row);
  }

  // 5. Deduplicate data_tabungan by natural ledger key
  const tabunganRows: Array<Record<string, string | number | null>> = [];
  const seenTabungan = new Set<string>();
  for (const row of parsedRows.data_tabungan) {
    const nis = legacySantriIdToNis.get(Number(row.santri_id));
    if (!nis) continue;
    const jenis = String(row.jenis_transaksi ?? '').trim();
    const nominal = Number(row.nominal ?? 0);
    const prev = Number(row.saldo_sebelumnya ?? 0);
    const next = Number(row.saldo_baru ?? 0);
    const tgl = normalizeDateOnly(row.tanggal_transaksi);
    const ket = String(row.keterangan ?? '').trim();
    const key = `${nis}|${jenis}|${nominal}|${prev}|${next}|${tgl}|${ket}`;
    if (seenTabungan.has(key)) {
      duplicateCountsInFile.data_tabungan += 1;
      continue;
    }
    seenTabungan.add(key);
    tabunganRows.push(row);
  }

  // 6. Deduplicate log_pengiriman_tunggakan
  const logRows: Array<Record<string, string | number | null>> = [];
  const seenLogs = new Set<string>();
  for (const row of parsedRows.log_pengiriman_tunggakan) {
    const nis = legacySantriIdToNis.get(Number(row.santri_id));
    const tKey = legacyTunggakanIdToKey.get(Number(row.tunggakan_id));
    if (!nis || !tKey) continue;
    const tujuan = String(row.no_wa_tujuan ?? '').trim();
    const tipe = String(row.tipe_pesan ?? 'informasi_bulanan').trim();
    const dikirim = normalizeDateOnly(row.dikirim_pada);
    const isi = String(row.isi_pesan ?? '').trim();
    const key = `${nis}|${tKey.jenis}|${tujuan}|${tipe}|${dikirim}|${isi}`;
    if (seenLogs.has(key)) {
      duplicateCountsInFile.log_pengiriman_tunggakan += 1;
      continue;
    }
    seenLogs.add(key);
    logRows.push(row);
  }

  const rowCounts: Record<LegacyTableName, number> = {
    users: legacyUsers.length,
    santri: santriRows.length,
    data_tunggakan: tunggakanRows.length,
    data_pembayaran: pembayaranRows.length,
    data_tabungan: tabunganRows.length,
    log_pengiriman_tunggakan: logRows.length,
  };

  const totalRows = Object.values(rowCounts).reduce((a, b) => a + b, 0);
  const warnings: string[] = [];
  if (totalRows === 0) {
    warnings.push(
      'File SQL hanya berisi struktur tabel (DDL) dan tidak memiliki baris data (INSERT INTO).'
    );
  }
  if (!detectedTables.includes('pengumuman')) {
    warnings.push(
      'Database lama belum memiliki tabel `pengumuman` (otomatis dibuat oleh migrasi PostgreSQL SIPONDOK).'
    );
  }

  const sqlChunks: string[] = [
    '-- ============================================================================',
    '-- SIPONDOK — PostgreSQL Idempotent Legacy Import Script (Auto-Generated)',
    '-- Jalankan HANYA setelah 7 tabel dari 202611300001_sipondok_schema.sql tersedia',
    '-- dan seluruh akun users sudah dibuat di Supabase Auth (auth.users + profiles).',
    '-- ============================================================================',
    'BEGIN;',
    '',
  ];

  // Santri (ON CONFLICT nomor_induk DO NOTHING)
  for (const row of santriRows) {
    const waliUsername =
      row.wali_user_id !== null && row.wali_user_id !== undefined
        ? legacyUserIdToUsername.get(Number(row.wali_user_id)) ?? null
        : null;
    sqlChunks.push(`INSERT INTO public.santri (nomor_induk, nama_santri, kelas, nama_wali, no_wa_wali, wali_user_id, saldo_tabungan, status_aktif)
SELECT ${sqlLiteral(String(row.nomor_induk ?? '').trim())}, ${sqlLiteral(String(row.nama_santri ?? '').trim())}, ${sqlLiteral(String(row.kelas ?? '').trim())}, ${sqlLiteral(String(row.nama_wali ?? '').trim())}, ${sqlLiteral(String(row.no_wa_wali ?? '').trim())}, ${
      waliUsername
        ? `(SELECT id FROM public.profiles WHERE lower(username) = ${sqlLiteral(waliUsername)} LIMIT 1)`
        : 'NULL'
    }, ${Number(row.saldo_tabungan ?? 0)}, ${sqlLiteral(String(row.status_aktif ?? 'aktif'))}
ON CONFLICT (nomor_induk) DO NOTHING;`);
  }

  // Data Tunggakan (deduplicated by santri_id + natural key)
  for (const row of tunggakanRows) {
    const nis = legacySantriIdToNis.get(Number(row.santri_id)) ?? '';
    const jenis = String(row.jenis_tagihan ?? 'Lainnya').trim();
    const ket = String(row.keterangan ?? '').trim();
    const batas = normalizeDateOnly(row.batas_pembayaran);
    const nominal = Number(row.nominal_tagihan ?? 0);
    const sisa = Number(row.sisa_nominal ?? 0);
    const terakhir = row.terakhir_dikirim
      ? sqlLiteral(normalizeDateOnly(row.terakhir_dikirim))
      : 'NULL';

    sqlChunks.push(`INSERT INTO public.data_tunggakan (santri_id, jenis_tagihan, keterangan, nominal_tagihan, sisa_nominal, batas_pembayaran, status_lunas, status_pengiriman, terakhir_dikirim)
SELECT s.id, ${sqlLiteral(jenis)}, ${sqlLiteral(ket)}, ${nominal}, ${sisa}, ${sqlLiteral(batas)}::date, ${sqlLiteral(String(row.status_lunas ?? 'belum_lunas'))}, ${sqlLiteral(String(row.status_pengiriman ?? 'belum_dikirim'))}, ${terakhir}::date
FROM public.santri s
WHERE s.nomor_induk = ${sqlLiteral(nis)}
  AND NOT EXISTS (
    SELECT 1 FROM public.data_tunggakan dt
    WHERE dt.santri_id = s.id
      AND dt.jenis_tagihan = ${sqlLiteral(jenis)}
      AND dt.keterangan = ${sqlLiteral(ket)}
      AND dt.batas_pembayaran = ${sqlLiteral(batas)}::date
      AND dt.nominal_tagihan = ${nominal}
  );`);
  }

  // Data Pembayaran (ON CONFLICT nomor_kuitansi DO NOTHING)
  for (const row of pembayaranRows) {
    const nis = legacySantriIdToNis.get(Number(row.santri_id)) ?? '';
    const kuitansi = String(row.nomor_kuitansi ?? '').trim();
    const tKey =
      row.tunggakan_id !== null && row.tunggakan_id !== undefined
        ? legacyTunggakanIdToKey.get(Number(row.tunggakan_id))
        : undefined;
    const adminUsername =
      legacyUserIdToUsername.get(Number(row.dicatat_oleh)) ?? null;

    const tunggakanLookup = tKey
      ? `(SELECT dt.id FROM public.data_tunggakan dt WHERE dt.santri_id = s.id AND dt.jenis_tagihan = ${sqlLiteral(tKey.jenis)} AND dt.keterangan = ${sqlLiteral(tKey.ket)} AND dt.batas_pembayaran = ${sqlLiteral(tKey.batas)}::date LIMIT 1)`
      : 'NULL';

    const adminLookup = adminUsername
      ? `COALESCE((SELECT p.id FROM public.profiles p WHERE lower(p.username) = ${sqlLiteral(adminUsername)} LIMIT 1), (SELECT p.id FROM public.profiles p WHERE p.role = 'admin' ORDER BY p.created_at ASC LIMIT 1))`
      : `(SELECT p.id FROM public.profiles p WHERE p.role = 'admin' ORDER BY p.created_at ASC LIMIT 1)`;

    sqlChunks.push(`INSERT INTO public.data_pembayaran (nomor_kuitansi, santri_id, tunggakan_id, jenis_pembayaran, metode_pembayaran, nominal, tanggal_bayar, status_verifikasi, alasan_penolakan, dicatat_oleh)
SELECT ${sqlLiteral(kuitansi)}, s.id, ${tunggakanLookup}, ${sqlLiteral(String(row.jenis_pembayaran ?? '').trim())}, ${sqlLiteral(String(row.metode_pembayaran ?? 'Tunai'))}, ${Number(row.nominal ?? 0)}, ${sqlLiteral(normalizeDateOnly(row.tanggal_bayar))}::date, ${sqlLiteral(String(row.status_verifikasi ?? 'sah'))}, ${sqlLiteral(row.alasan_penolakan ? String(row.alasan_penolakan) : null)}, ${adminLookup}
FROM public.santri s
WHERE s.nomor_induk = ${sqlLiteral(nis)}
ON CONFLICT (nomor_kuitansi) DO NOTHING;`);
  }

  // Data Tabungan (deduplicated ledger)
  for (const row of tabunganRows) {
    const nis = legacySantriIdToNis.get(Number(row.santri_id)) ?? '';
    const jenis = String(row.jenis_transaksi ?? 'setoran').trim();
    const nominal = Number(row.nominal ?? 0);
    const prev = Number(row.saldo_sebelumnya ?? 0);
    const next = Number(row.saldo_baru ?? 0);
    const tgl = normalizeDateOnly(row.tanggal_transaksi);
    const ket = row.keterangan ? String(row.keterangan).trim() : null;
    const adminUsername =
      legacyUserIdToUsername.get(Number(row.dicatat_oleh)) ?? null;
    const adminLookup = adminUsername
      ? `COALESCE((SELECT p.id FROM public.profiles p WHERE lower(p.username) = ${sqlLiteral(adminUsername)} LIMIT 1), (SELECT p.id FROM public.profiles p WHERE p.role = 'admin' ORDER BY p.created_at ASC LIMIT 1))`
      : `(SELECT p.id FROM public.profiles p WHERE p.role = 'admin' ORDER BY p.created_at ASC LIMIT 1)`;

    sqlChunks.push(`INSERT INTO public.data_tabungan (santri_id, jenis_transaksi, nominal, saldo_sebelumnya, saldo_baru, tanggal_transaksi, keterangan, dicatat_oleh)
SELECT s.id, ${sqlLiteral(jenis)}, ${nominal}, ${prev}, ${next}, ${sqlLiteral(tgl)}::date, ${sqlLiteral(ket)}, ${adminLookup}
FROM public.santri s
WHERE s.nomor_induk = ${sqlLiteral(nis)}
  AND NOT EXISTS (
    SELECT 1 FROM public.data_tabungan tb
    WHERE tb.santri_id = s.id
      AND tb.jenis_transaksi = ${sqlLiteral(jenis)}
      AND tb.nominal = ${nominal}
      AND tb.saldo_sebelumnya = ${prev}
      AND tb.saldo_baru = ${next}
      AND tb.tanggal_transaksi = ${sqlLiteral(tgl)}::date
      AND COALESCE(tb.keterangan, '') = ${sqlLiteral(ket ?? '')}
  );`);
  }

  // Log Pengiriman Tunggakan
  for (const row of logRows) {
    const nis = legacySantriIdToNis.get(Number(row.santri_id)) ?? '';
    const tKey = legacyTunggakanIdToKey.get(Number(row.tunggakan_id));
    if (!tKey) continue;
    const tujuan = String(row.no_wa_tujuan ?? '').trim();
    const tipe = String(row.tipe_pesan ?? 'informasi_bulanan').trim();
    const isi = String(row.isi_pesan ?? '').trim();
    const statusKirim = String(row.status_kirim ?? 'terkirim').trim();
    const dikirim = normalizeDateOnly(row.dikirim_pada);

    sqlChunks.push(`INSERT INTO public.log_pengiriman_tunggakan (tunggakan_id, santri_id, no_wa_tujuan, tipe_pesan, isi_pesan, status_kirim, catatan_error, dikirim_pada)
SELECT dt.id, s.id, ${sqlLiteral(tujuan)}, ${sqlLiteral(tipe)}, ${sqlLiteral(isi)}, ${sqlLiteral(statusKirim)}, ${sqlLiteral(row.catatan_error ? String(row.catatan_error) : null)}, ${sqlLiteral(dikirim)}::date
FROM public.santri s
JOIN public.data_tunggakan dt
  ON dt.santri_id = s.id
 AND dt.jenis_tagihan = ${sqlLiteral(tKey.jenis)}
 AND dt.keterangan = ${sqlLiteral(tKey.ket)}
 AND dt.batas_pembayaran = ${sqlLiteral(tKey.batas)}::date
WHERE s.nomor_induk = ${sqlLiteral(nis)}
  AND NOT EXISTS (
    SELECT 1 FROM public.log_pengiriman_tunggakan lg
    WHERE lg.tunggakan_id = dt.id
      AND lg.santri_id = s.id
      AND lg.no_wa_tujuan = ${sqlLiteral(tujuan)}
      AND lg.tipe_pesan = ${sqlLiteral(tipe)}
      AND lg.dikirim_pada = ${sqlLiteral(dikirim)}::date
      AND lg.isi_pesan = ${sqlLiteral(isi)}
  );`);
  }

  // Sinkronisasi ulang saldo_tabungan santri berdasarkan ledger data_tabungan
  if (tabunganRows.length > 0) {
    sqlChunks.push('');
    sqlChunks.push(`UPDATE public.santri s
SET saldo_tabungan = COALESCE((
  SELECT SUM(CASE WHEN tb.jenis_transaksi = 'setoran' THEN tb.nominal ELSE -tb.nominal END)
  FROM public.data_tabungan tb
  WHERE tb.santri_id = s.id
), 0);`);
  }

  sqlChunks.push('');
  sqlChunks.push('COMMIT;');

  return {
    summary: {
      hasInsertData: totalRows > 0,
      isSchemaTemplateOnly: totalRows === 0,
      detectedTables,
      rowCounts,
      duplicateCountsInFile,
      warnings,
    },
    legacyUsers,
    postgresImportSql: sqlChunks.join('\n'),
  };
}
