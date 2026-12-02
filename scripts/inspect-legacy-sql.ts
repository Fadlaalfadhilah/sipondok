import fs from 'node:fs';
import path from 'node:path';
import { prepareLegacyMysqlImport } from '../src/utils/legacySqlImportPrep';

const inputArg =
  process.argv[2] || 'public/assets/aistudio/sipondok_db_revisi_65f34531.sql';
const resolvedInput = path.resolve(process.cwd(), inputArg);

if (!fs.existsSync(resolvedInput)) {
  console.error(`File SQL tidak ditemukan: ${resolvedInput}`);
  process.exit(1);
}

const sqlText = fs.readFileSync(resolvedInput, 'utf8');
const result = prepareLegacyMysqlImport(sqlText);

console.log('=== HASIL INSPEKSI FILE SQL LAMA ===');
console.log(`File: ${inputArg}`);
console.log(JSON.stringify(result.summary, null, 2));

if (result.summary.hasInsertData) {
  const outSqlPath = resolvedInput.replace(/\.sql$/i, '.postgres_import.sql');
  const outUsersPath = resolvedInput.replace(/\.sql$/i, '.legacy_users.json');
  fs.writeFileSync(outSqlPath, result.postgresImportSql, 'utf8');
  fs.writeFileSync(outUsersPath, JSON.stringify(result.legacyUsers, null, 2), 'utf8');
  console.log(`\nSkrip PostgreSQL siap (belum dijalankan): ${outSqlPath}`);
  console.log(`Manifest akun Auth (belum dijalankan): ${outUsersPath}`);
} else {
  console.log(
    '\nTidak ada data INSERT INTO di file ini (hanya template struktur tabel).'
  );
}
