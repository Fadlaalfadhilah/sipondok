import type {
  AdminRoute,
  AuthUser,
  JenisTransaksiTabungan,
  MetodePembayaran,
  MonthlyChartPoint,
  PembayaranRow,
  PengumumanPondok,
  SantriRow,
  StatusLunas,
  StatusVerifikasi,
  TabunganTxRow,
  TunggakanRow,
  UnifiedNotificationItem,
  WaliLinkRequest,
  WaliRoute,
} from '../types/sipondok';

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * Memformat input nominal angka menjadi format ribuan bertitik (mis. "100000" -> "100.000").
 */
export function formatRibuanInput(
  value: string | number | null | undefined
): string {
  if (value === null || value === undefined) return '';
  let digits = '';
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0) return '';
    digits = String(Math.floor(value));
  } else {
    digits = value.replace(/\D/g, '');
  }
  if (!digits) return '';
  const normalized = digits.replace(/^0+(?=\d)/, '');
  return normalized.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/**
 * Mengurai string nominal bertitik (mis. "100.000") menjadi angka bulat (100000).
 */
export function parseRibuanInput(value: string | null | undefined): number {
  if (!value) return 0;
  const digits = value.replace(/\D/g, '');
  if (!digits) return 0;
  const parsed = Number(digits);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function formatTanggalIndonesia(isoDate: string | null | undefined): string {
  if (!isoDate) return '-';
  const dateOnly = isoDate.slice(0, 10);
  const parsed = new Date(`${dateOnly}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

/**
 * Memformat waktu (jam.menit WIB) hanya jika string timestamp memiliki informasi waktu.
 * Mengembalikan string kosong bila tidak tersedia (tidak pernah mengembalikan tanda strip).
 */
export function formatWaktuIndonesia(isoTimestamp: string | null | undefined): string {
  if (!isoTimestamp) return '';
  const trimmed = isoTimestamp.trim();
  // Date-only (YYYY-MM-DD) tidak memiliki waktu
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return '';
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return '';
  const timeStr = new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(parsed);
  return `${timeStr} WIB`;
}

export function truncateNotificationText(text: string | null | undefined, maxLen = 110): string {
  const clean = (text ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 3).trimEnd()}...`;
}

/**
 * Validasi keunikan Nomor Induk Santri (UC-01, FR-01).
 */
export function isNomorIndukUnique(
  nomorInduk: string,
  daftarSantri: Pick<SantriRow, 'id' | 'nomor_induk'>[],
  editingId?: number
): boolean {
  const normalized = nomorInduk.trim().toLowerCase();
  if (!normalized) return false;
  return !daftarSantri.some(
    (s) =>
      s.nomor_induk.trim().toLowerCase() === normalized &&
      s.id !== editingId
  );
}

/**
 * Pencarian santri berdasarkan nomor induk, nama santri, atau nama wali.
 */
export function searchSantri<
  T extends Pick<SantriRow, 'nomor_induk' | 'nama_santri' | 'nama_wali'>
>(daftarSantri: T[], query: string): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return daftarSantri;
  return daftarSantri.filter(
    (s) =>
      s.nomor_induk.toLowerCase().includes(q) ||
      s.nama_santri.toLowerCase().includes(q) ||
      s.nama_wali.toLowerCase().includes(q)
  );
}

/**
 * Cek apakah batas pembayaran sudah terlewati terhadap tanggal referensi.
 */
export function isPastDueDate(
  tunggakan: Pick<TunggakanRow, 'sisa_nominal' | 'status_lunas' | 'batas_pembayaran'>,
  referenceDate?: string
): boolean {
  if (tunggakan.status_lunas === 'lunas' || Number(tunggakan.sisa_nominal) <= 0) {
    return false;
  }
  const ref = referenceDate ?? new Date().toISOString().slice(0, 10);
  return tunggakan.batas_pembayaran.slice(0, 10) < ref;
}

/**
 * Cek apakah tagihan belum lunas mendekati jatuh tempo (hari ini s.d. N hari ke depan).
 */
export function isApproachingDueDate(
  tunggakan: Pick<TunggakanRow, 'sisa_nominal' | 'status_lunas' | 'batas_pembayaran'>,
  referenceDate?: string,
  withinDays = 7
): boolean {
  if (tunggakan.status_lunas === 'lunas' || Number(tunggakan.sisa_nominal) <= 0) {
    return false;
  }
  const refStr = (referenceDate ?? new Date().toISOString().slice(0, 10)).slice(0, 10);
  const dueStr = tunggakan.batas_pembayaran.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(refStr) || !/^\d{4}-\d{2}-\d{2}$/.test(dueStr)) {
    return false;
  }
  if (dueStr < refStr) return false;
  const refMs = Date.parse(`${refStr}T00:00:00Z`);
  const dueMs = Date.parse(`${dueStr}T00:00:00Z`);
  const diffDays = Math.round((dueMs - refMs) / 86_400_000);
  return diffDays >= 0 && diffDays <= withinDays;
}

function isWithinRecentDays(
  timestampOrDate: string | null | undefined,
  referenceDate?: string,
  withinDays = 14
): boolean {
  const raw = (timestampOrDate ?? '').trim().slice(0, 10);
  const refStr = (referenceDate ?? new Date().toISOString().slice(0, 10)).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || !/^\d{4}-\d{2}-\d{2}$/.test(refStr)) {
    return false;
  }
  const dMs = Date.parse(`${raw}T00:00:00Z`);
  const refMs = Date.parse(`${refStr}T00:00:00Z`);
  const diffDays = Math.round((refMs - dMs) / 86_400_000);
  return diffDays >= 0 && diffDays <= withinDays;
}

/**
 * Validasi nomor WhatsApp sederhana untuk pengiriman informasi tunggakan (UC-06 6a).
 */
export function isValidWhatsAppContact(phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  return (
    (digits.startsWith('08') && digits.length >= 10 && digits.length <= 15) ||
    (digits.startsWith('62') && digits.length >= 11 && digits.length <= 15)
  );
}

export interface WhatsAppTunggakanValidation {
  ok: boolean;
  digits: string;
  warning?: string;
}

/**
 * Validasi nomor WhatsApp pengiriman informasi tunggakan:
 * wajib tepat 12 angka dan diawali 08. Jika kurang dari 12 angka atau format tidak sesuai,
 * mengembalikan peringatan yang jelas.
 */
export function validateTunggakanWhatsAppNumber(
  phone: string | null | undefined
): WhatsAppTunggakanValidation {
  const raw = String(phone ?? '').trim();
  const digits = raw.replace(/\D/g, '');
  if (!digits) {
    return {
      ok: false,
      digits: '',
      warning:
        'Peringatan: Nomor WhatsApp wali santri belum diisi. Nomor wajib terdiri dari 12 angka yang diawali 08.',
    };
  }
  if (!digits.startsWith('08')) {
    return {
      ok: false,
      digits,
      warning: `Peringatan: Nomor "${raw}" tidak diawali 08. Nomor wajib terdiri dari 12 angka dan diawali 08.`,
    };
  }
  if (digits.length < 12) {
    return {
      ok: false,
      digits,
      warning: `Peringatan: Nomor WhatsApp baru ${digits.length} angka (kurang dari 12 angka). Nomor wajib 12 angka yang diawali 08.`,
    };
  }
  if (digits.length > 12) {
    return {
      ok: false,
      digits,
      warning: `Peringatan: Nomor WhatsApp berjumlah ${digits.length} angka (melebihi 12 angka). Nomor wajib tepat 12 angka yang diawali 08.`,
    };
  }
  return {
    ok: true,
    digits,
  };
}

/**
 * Menyusun teks pesan pengingat tunggakan otomatis (tanpa tautan wa.me).
 * Memuat nama wali, nama santri, kelas, jenis tagihan, nominal tunggakan, dan tanggal jatuh tempo.
 */
export function buildTunggakanWhatsAppMessage(params: {
  namaWali?: string | null;
  namaSantri: string;
  kelas: string;
  jenisTagihan: string;
  keterangan?: string | null;
  sisaNominal: number;
  batasPembayaran: string;
  tipePesan?: 'informasi_bulanan' | 'pengingat_otomatis';
}): string {
  const wali = (params.namaWali ?? '').trim() || 'Bapak/Ibu Wali Santri';
  const santri = params.namaSantri.trim() || '-';
  const kelas = params.kelas.trim() || '-';
  const jenis = params.jenisTagihan.trim() || 'Tagihan Pondok';
  const ket = (params.keterangan ?? '').trim();
  const nominalText = formatRupiah(Math.max(0, Number(params.sisaNominal) || 0));
  const jatuhTempoText = formatTanggalIndonesia(params.batasPembayaran);
  const header =
    params.tipePesan === 'pengingat_otomatis'
      ? '*Pengingat Jatuh Tempo Tagihan Pondok*'
      : '*Informasi Tagihan Administrasi Santri*';

  const lines = [
    header,
    '',
    `Assalamu'alaikum ${wali},`,
    `Berikut kami sampaikan rincian tagihan ananda *${santri}* (Kelas *${kelas}*):`,
    `- Jenis Tagihan: *${jenis}*`,
    ...(ket ? [`- Keterangan: ${ket}`] : []),
    `- Nominal Tunggakan: *${nominalText}*`,
    `- Tanggal Jatuh Tempo: *${jatuhTempoText}*`,
    '',
    'Mohon berkenan menyelesaikan atau mengonfirmasi pembayaran melalui portal RANIA Pondok Pesantren Ulumul Qur\'an. Terima kasih.',
    'Wassalamu\'alaikum wr. wb.',
  ];

  return lines.join('\n');
}

export interface SavingsCalculationResult {
  ok: boolean;
  saldoBaru?: number;
  error?: string;
}

/**
 * Perhitungan saldo tabungan konsisten dengan ledger `data_tabungan`.
 */
export function calculateNewSavingsBalance(
  saldoSebelumnya: number,
  jenisTransaksi: JenisTransaksiTabungan,
  nominal: number
): SavingsCalculationResult {
  if (!Number.isFinite(nominal) || nominal <= 0) {
    return {
      ok: false,
      error: 'Nominal transaksi harus lebih dari Rp0.',
    };
  }

  if (jenisTransaksi === 'setoran') {
    return {
      ok: true,
      saldoBaru: saldoSebelumnya + nominal,
    };
  }

  if (nominal > saldoSebelumnya) {
    return {
      ok: false,
      error: `Penarikan melebihi saldo saat ini (${formatRupiah(saldoSebelumnya)}).`,
    };
  }

  return {
    ok: true,
    saldoBaru: saldoSebelumnya - nominal,
  };
}

export function isBsiMethod(metode: MetodePembayaran | string): boolean {
  return metode === 'Transfer BSI' || metode === 'Virtual Account BSI';
}

export function getStatusVerifikasiLabel(
  status: StatusVerifikasi | string
): string {
  if (status === 'sah') return 'Sah';
  if (status === 'menunggu_verifikasi') return 'Menunggu Verifikasi';
  return 'Ditolak';
}

export interface PaymentValidationResult {
  ok: boolean;
  availableRemaining: number;
  error?: string;
}

/**
 * Validasi nominal pembayaran agar tidak pernah melebihi sisa tagihan
 * (termasuk memperhitungkan pengajuan lain yang masih menunggu verifikasi).
 */
export function validatePaymentNominalAgainstRemaining(params: {
  nominal: number;
  sisaNominal: number;
  pendingNominal?: number;
}): PaymentValidationResult {
  const sisa = Math.max(0, Number(params.sisaNominal) || 0);
  const pending = Math.max(0, Number(params.pendingNominal ?? 0) || 0);
  const availableRemaining = Math.max(0, sisa - pending);
  const nominal = Number(params.nominal);

  if (sisa <= 0) {
    return {
      ok: false,
      availableRemaining: 0,
      error: 'Tagihan ini sudah lunas (sisa tagihan Rp0).',
    };
  }

  if (!Number.isFinite(nominal) || nominal <= 0) {
    return {
      ok: false,
      availableRemaining,
      error: 'Nominal pembayaran harus lebih dari Rp0.',
    };
  }

  if (nominal > sisa) {
    return {
      ok: false,
      availableRemaining,
      error: `Nominal pembayaran (${formatRupiah(nominal)}) tidak boleh melebihi sisa tagihan (${formatRupiah(sisa)}).`,
    };
  }

  if (pending > 0 && nominal > availableRemaining) {
    return {
      ok: false,
      availableRemaining,
      error: `Nominal melebihi sisa tagihan yang belum diajukan (${formatRupiah(availableRemaining)}), karena ada ${formatRupiah(pending)} menunggu verifikasi Admin.`,
    };
  }

  return {
    ok: true,
    availableRemaining,
  };
}

export interface BillSettlementResult {
  ok: boolean;
  sisaBaru?: number;
  statusLunas?: StatusLunas;
  error?: string;
}

/**
 * Menghitung sisa tagihan dan status_lunas baru setelah pembayaran SAH diverifikasi.
 */
export function computeBillStateAfterVerifiedPayment(params: {
  nominalTagihan: number;
  sisaNominal: number;
  nominalBayar: number;
}): BillSettlementResult {
  const nominalTagihan = Number(params.nominalTagihan) || 0;
  const sisaNominal = Number(params.sisaNominal) || 0;
  const nominalBayar = Number(params.nominalBayar);

  const check = validatePaymentNominalAgainstRemaining({
    nominal: nominalBayar,
    sisaNominal,
  });
  if (!check.ok) {
    return { ok: false, error: check.error };
  }

  const sisaBaru = Math.max(0, sisaNominal - nominalBayar);
  let statusLunas: StatusLunas;
  if (sisaBaru <= 0) {
    statusLunas = 'lunas';
  } else if (sisaBaru < nominalTagihan) {
    statusLunas = 'sebagian';
  } else {
    statusLunas = 'belum_lunas';
  }

  return {
    ok: true,
    sisaBaru,
    statusLunas,
  };
}

export interface PaymentVerificationSimulationResult {
  ok: boolean;
  nextPaymentStatus?: StatusVerifikasi;
  nextSisaNominal?: number;
  nextStatusLunas?: StatusLunas;
  alasanPenolakan?: string | null;
  error?: string;
}

/**
 * Simulasi aturan verifikasi pembayaran oleh Admin (anti double-verify,
 * penolakan tidak mengurangi sisa tagihan, persetujuan mengurangi sisa tagihan).
 */
export function applyPaymentVerificationDecision(params: {
  currentStatus: StatusVerifikasi;
  nominalBayar: number;
  nominalTagihan: number;
  sisaNominal: number;
  decision: 'sah' | 'ditolak';
  alasanPenolakan?: string | null;
}): PaymentVerificationSimulationResult {
  if (params.currentStatus !== 'menunggu_verifikasi') {
    return {
      ok: false,
      error: `Pembayaran sudah diproses sebelumnya (${getStatusVerifikasiLabel(params.currentStatus)}).`,
    };
  }

  if (params.decision === 'ditolak') {
    const cleanReason = (params.alasanPenolakan ?? '').trim();
    if (cleanReason.length < 3) {
      return {
        ok: false,
        error: 'Alasan penolakan wajib diisi minimal 3 karakter.',
      };
    }
    return {
      ok: true,
      nextPaymentStatus: 'ditolak',
      nextSisaNominal: Number(params.sisaNominal) || 0,
      nextStatusLunas:
        Number(params.sisaNominal) <= 0
          ? 'lunas'
          : Number(params.sisaNominal) < Number(params.nominalTagihan)
            ? 'sebagian'
            : 'belum_lunas',
      alasanPenolakan: cleanReason,
    };
  }

  const settled = computeBillStateAfterVerifiedPayment({
    nominalTagihan: params.nominalTagihan,
    sisaNominal: params.sisaNominal,
    nominalBayar: params.nominalBayar,
  });

  if (!settled.ok) {
    return {
      ok: false,
      error: settled.error,
    };
  }

  return {
    ok: true,
    nextPaymentStatus: 'sah',
    nextSisaNominal: settled.sisaBaru,
    nextStatusLunas: settled.statusLunas,
    alasanPenolakan: null,
  };
}

const MONTH_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

/**
 * Menyusun data grafik bulanan 6 bulan terakhir dari data pembayaran & tunggakan riil PostgreSQL.
 */
export function buildMonthlyPaymentArrearsSeries(
  pembayaranList: Pick<PembayaranRow, 'nominal' | 'tanggal_bayar' | 'status_verifikasi'>[],
  tunggakanList: Pick<TunggakanRow, 'sisa_nominal' | 'batas_pembayaran' | 'status_lunas'>[],
  monthsCount = 6,
  referenceDate: Date = new Date()
): MonthlyChartPoint[] {
  const buckets: Array<{ key: string; label: string; pembayaran: number; tunggakan: number }> = [];
  const baseYear = referenceDate.getFullYear();
  const baseMonth = referenceDate.getMonth();

  for (let i = monthsCount - 1; i >= 0; i -= 1) {
    const dt = new Date(baseYear, baseMonth - i, 1);
    const ym = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    const label = `${MONTH_SHORT_ID[dt.getMonth()]} '${String(dt.getFullYear()).slice(-2)}`;
    buckets.push({ key: ym, label, pembayaran: 0, tunggakan: 0 });
  }

  const bucketMap = new Map(buckets.map((b) => [b.key, b]));

  for (const p of pembayaranList) {
    if (p.status_verifikasi !== 'sah') continue;
    const ym = (p.tanggal_bayar || '').slice(0, 7);
    const target = bucketMap.get(ym);
    if (target) {
      target.pembayaran += Number(p.nominal) || 0;
    }
  }

  for (const t of tunggakanList) {
    if (t.status_lunas === 'lunas' || Number(t.sisa_nominal) <= 0) continue;
    const ym = (t.batas_pembayaran || '').slice(0, 7);
    const target = bucketMap.get(ym);
    if (target) {
      target.tunggakan += Number(t.sisa_nominal) || 0;
    }
  }

  return buckets.map(({ label, pembayaran, tunggakan }) => ({
    bulan: label,
    pembayaran,
    tunggakan,
  }));
}

export interface MonthlySavingsPoint {
  bulan: string;
  setoran: number;
  penarikan: number;
  netto: number;
  saldoKumulatif: number;
}

/**
 * Menyusun deret perkembangan tabungan santri 6 bulan terakhir dari tabel `data_tabungan`.
 */
export function buildMonthlySavingsSeries(
  txList: Array<{
    jenis_transaksi: JenisTransaksiTabungan;
    nominal: number;
    tanggal_transaksi: string;
  }>,
  currentTotalSaldo = 0,
  monthsCount = 6,
  referenceDate: Date = new Date()
): MonthlySavingsPoint[] {
  const buckets: Array<{
    key: string;
    label: string;
    setoran: number;
    penarikan: number;
  }> = [];
  const baseYear = referenceDate.getFullYear();
  const baseMonth = referenceDate.getMonth();

  for (let i = monthsCount - 1; i >= 0; i -= 1) {
    const dt = new Date(baseYear, baseMonth - i, 1);
    const ym = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    const label = `${MONTH_SHORT_ID[dt.getMonth()]} '${String(dt.getFullYear()).slice(-2)}`;
    buckets.push({ key: ym, label, setoran: 0, penarikan: 0 });
  }

  const bucketMap = new Map(buckets.map((b) => [b.key, b]));
  for (const tx of txList) {
    const ym = (tx.tanggal_transaksi || '').slice(0, 7);
    const target = bucketMap.get(ym);
    if (!target) continue;
    const nominal = Number(tx.nominal) || 0;
    if (tx.jenis_transaksi === 'setoran') {
      target.setoran += nominal;
    } else {
      target.penarikan += nominal;
    }
  }

  const totalWindowNet = buckets.reduce(
    (sum, b) => sum + (b.setoran - b.penarikan),
    0
  );
  let runningSaldo = Math.max(0, Number(currentTotalSaldo) - totalWindowNet);

  return buckets.map((b) => {
    const netto = b.setoran - b.penarikan;
    runningSaldo = Math.max(0, runningSaldo + netto);
    return {
      bulan: b.label,
      setoran: b.setoran,
      penarikan: b.penarikan,
      netto,
      saldoKumulatif: runningSaldo,
    };
  });
}

export interface SantriDistributionSummary {
  total: number;
  aktif: number;
  lulus: number;
  nonaktif: number;
  kelasBreakdown: Array<{ kelas: string; count: number }>;
}

/**
 * Menghitung distribusi status aktif dan sebaran kelas santri dari tabel `santri`.
 */
export function buildSantriDistribution(
  santriList: Array<Pick<SantriRow, 'status_aktif' | 'kelas'>>
): SantriDistributionSummary {
  let aktif = 0;
  let lulus = 0;
  let nonaktif = 0;
  const kelasMap = new Map<string, number>();

  for (const s of santriList) {
    if (s.status_aktif === 'aktif') aktif += 1;
    else if (s.status_aktif === 'lulus') lulus += 1;
    else nonaktif += 1;

    const kls = (s.kelas || 'Lainnya').trim() || 'Lainnya';
    kelasMap.set(kls, (kelasMap.get(kls) ?? 0) + 1);
  }

  const kelasBreakdown = Array.from(kelasMap.entries())
    .map(([kelas, count]) => ({ kelas, count }))
    .sort((a, b) => b.count - a.count || a.kelas.localeCompare(b.kelas, 'id'));

  return {
    total: santriList.length,
    aktif,
    lulus,
    nonaktif,
    kelasBreakdown,
  };
}

export interface AdminTimelineEntry {
  id: string;
  kind: 'pembayaran' | 'tunggakan' | 'tabungan' | 'pengumuman';
  title: string;
  subtitle: string;
  amountLabel?: string;
  dateIso: string;
  route: 'pembayaran' | 'tunggakan' | 'tabungan' | 'pengumuman';
  santriId?: number;
}

export function buildAdminActivityTimeline(params: {
  pembayaran: Array<
    Pick<
      PembayaranRow,
      | 'id'
      | 'santri_id'
      | 'nama_santri'
      | 'jenis_pembayaran'
      | 'metode_pembayaran'
      | 'nominal'
      | 'tanggal_bayar'
      | 'status_verifikasi'
    >
  >;
  tunggakan: Array<
    Pick<
      TunggakanRow,
      | 'id'
      | 'santri_id'
      | 'nama_santri'
      | 'jenis_tagihan'
      | 'sisa_nominal'
      | 'batas_pembayaran'
      | 'status_lunas'
    >
  >;
  tabungan: Array<{
    id: number;
    santri_id: number;
    nama_santri?: string;
    jenis_transaksi: JenisTransaksiTabungan;
    nominal: number;
    tanggal_transaksi: string;
  }>;
  pengumuman: Array<{
    id: string;
    judul: string;
    kategori: string;
    tanggal: string;
  }>;
}): AdminTimelineEntry[] {
  const items: AdminTimelineEntry[] = [];

  for (const p of params.pembayaran.slice(0, 6)) {
    const statusLabel =
      p.status_verifikasi === 'sah'
        ? 'Terverifikasi Sah'
        : p.status_verifikasi === 'menunggu_verifikasi'
          ? 'Menunggu Verifikasi'
          : 'Ditolak';
    items.push({
      id: `pay-${p.id}`,
      kind: 'pembayaran',
      title: `${p.nama_santri} · ${p.jenis_pembayaran}`,
      subtitle: `${p.metode_pembayaran} (${statusLabel})`,
      amountLabel: formatRupiah(Number(p.nominal)),
      dateIso: p.tanggal_bayar,
      route: 'pembayaran',
      santriId: p.santri_id,
    });
  }

  for (const tx of params.tabungan.slice(0, 5)) {
    items.push({
      id: `tab-${tx.id}`,
      kind: 'tabungan',
      title: `${tx.nama_santri ?? `Santri #${tx.santri_id}`} · ${
        tx.jenis_transaksi === 'setoran' ? 'Setoran Tabungan' : 'Penarikan Uang Saku'
      }`,
      subtitle: 'Mutasi buku tabungan santri',
      amountLabel: `${tx.jenis_transaksi === 'setoran' ? '+' : '-'}${formatRupiah(Number(tx.nominal))}`,
      dateIso: tx.tanggal_transaksi,
      route: 'tabungan',
      santriId: tx.santri_id,
    });
  }

  for (const t of params.tunggakan
    .filter((row) => row.status_lunas !== 'lunas' && Number(row.sisa_nominal) > 0)
    .slice(0, 4)) {
    items.push({
      id: `tag-${t.id}`,
      kind: 'tunggakan',
      title: `${t.nama_santri} · ${t.jenis_tagihan}`,
      subtitle: isPastDueDate(t)
        ? `Melewati batas bayar ${formatTanggalIndonesia(t.batas_pembayaran)}`
        : `Jatuh tempo ${formatTanggalIndonesia(t.batas_pembayaran)}`,
      amountLabel: formatRupiah(Number(t.sisa_nominal)),
      dateIso: t.batas_pembayaran,
      route: 'tunggakan',
      santriId: t.santri_id,
    });
  }

  for (const ann of params.pengumuman.slice(0, 4)) {
    items.push({
      id: `ann-${ann.id}`,
      kind: 'pengumuman',
      title: ann.judul,
      subtitle: `Pengumuman Resmi · ${ann.kategori}`,
      dateIso: ann.tanggal,
      route: 'pengumuman',
    });
  }

  return items
    .sort((a, b) => (b.dateIso || '').localeCompare(a.dateIso || ''))
    .slice(0, 10);
}

export interface WaliPaymentProgressSummary {
  totalPaid: number;
  totalOutstanding: number;
  totalObligation: number;
  paidPercent: number;
  settledCount: number;
  totalBillsCount: number;
}

/**
 * Menghitung progres pelunasan tagihan santri untuk bilah progres portal Wali Santri.
 */
export function calculateWaliPaymentProgress(params: {
  tunggakanAnak: Array<
    Pick<TunggakanRow, 'nominal_tagihan' | 'sisa_nominal' | 'status_lunas'>
  >;
  pembayaranAnak: Array<
    Pick<PembayaranRow, 'nominal' | 'status_verifikasi'>
  >;
}): WaliPaymentProgressSummary {
  const totalOutstanding = params.tunggakanAnak
    .filter((t) => t.status_lunas !== 'lunas' && Number(t.sisa_nominal) > 0)
    .reduce((sum, t) => sum + Number(t.sisa_nominal), 0);

  const totalTagihanBase = params.tunggakanAnak.reduce(
    (sum, t) => sum + Number(t.nominal_tagihan),
    0
  );

  const totalPembayaranSah = params.pembayaranAnak
    .filter((p) => p.status_verifikasi === 'sah')
    .reduce((sum, p) => sum + Number(p.nominal), 0);

  const totalPaid =
    totalPembayaranSah > 0
      ? totalPembayaranSah
      : Math.max(0, totalTagihanBase - totalOutstanding);

  const totalObligation = Math.max(
    totalTagihanBase,
    totalPaid + totalOutstanding
  );

  const paidPercent =
    totalObligation <= 0
      ? params.tunggakanAnak.length === 0
        ? 100
        : 0
      : Math.min(100, Math.round((totalPaid / totalObligation) * 100));

  const settledCount = params.tunggakanAnak.filter(
    (t) => t.status_lunas === 'lunas' || Number(t.sisa_nominal) <= 0
  ).length;

  return {
    totalPaid,
    totalOutstanding,
    totalObligation,
    paidPercent,
    settledCount,
    totalBillsCount: params.tunggakanAnak.length,
  };
}

export type AdminPriorityLevel = 1 | 2 | 3;

export interface AdminPriorityNotification {
  id: string;
  priority: AdminPriorityLevel;
  priorityLabel: 'Prioritas Utama' | 'Perlu Tindakan' | 'Informasi';
  category:
    | 'Wali Baru Terdaftar'
    | 'Verifikasi Pembayaran'
    | 'Lewat Batas Bayar'
    | 'Mendekati Jatuh Tempo'
    | 'Pengajuan Wali'
    | 'Kontak WA Tidak Valid'
    | 'Pembayaran Ditolak'
    | 'Tagihan Aktif'
    | 'Pengumuman Pondok'
    | 'Pembayaran Terverifikasi';
  title: string;
  description: string;
  amountLabel?: string;
  dateIso: string;
  createdAt?: string;
  sortTimestamp: string;
  route: AdminRoute;
  santriId?: number;
}

function normalizeSortTimestamp(
  primaryTs?: string | null,
  fallbackDate?: string | null
): string {
  const ts = (primaryTs ?? '').trim();
  if (ts) {
    const parsed = Date.parse(ts);
    if (!Number.isNaN(parsed)) return new Date(parsed).toISOString();
  }
  const d = (fallbackDate ?? '').trim().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
    return `${d}T00:00:00.000Z`;
  }
  return '';
}

/**
 * Menyusun daftar notifikasi Admin dari data Supabase,
 * diurutkan berdasarkan tanggal terbaru dengan tingkat prioritas operasional.
 */
export function buildAdminPriorityNotifications(params: {
  tunggakan: Array<
    Pick<
      TunggakanRow,
      | 'id'
      | 'santri_id'
      | 'nama_santri'
      | 'kelas'
      | 'jenis_tagihan'
      | 'sisa_nominal'
      | 'batas_pembayaran'
      | 'status_lunas'
      | 'no_wa_wali'
      | 'created_at'
      | 'updated_at'
    >
  >;
  pembayaran: Array<
    Pick<
      PembayaranRow,
      | 'id'
      | 'santri_id'
      | 'nama_santri'
      | 'jenis_pembayaran'
      | 'metode_pembayaran'
      | 'nominal'
      | 'tanggal_bayar'
      | 'status_verifikasi'
      | 'alasan_penolakan'
      | 'created_at'
    >
  >;
  pengumuman: Array<
    Pick<PengumumanPondok, 'id' | 'judul' | 'isi' | 'kategori' | 'tanggal' | 'created_at'>
  >;
  waliRequests?: Array<
    Pick<WaliLinkRequest, 'id' | 'status' | 'nomor_induk_input' | 'created_at' | 'wali' | 'santri'>
  >;
  waliProfiles?: Array<
    Pick<AuthUser, 'id' | 'nama_lengkap' | 'username' | 'no_wa' | 'role' | 'created_at'>
  >;
  referenceDate?: string;
}): AdminPriorityNotification[] {
  const refDate = params.referenceDate ?? new Date().toISOString().slice(0, 10);
  const items: AdminPriorityNotification[] = [];

  const unpaid = params.tunggakan.filter(
    (t) => t.status_lunas !== 'lunas' && Number(t.sisa_nominal) > 0
  );

  // Prioritas 1A: Tagihan lewat batas pembayaran
  const overdueBills = unpaid
    .filter((t) => isPastDueDate(t, refDate))
    .sort((a, b) =>
      normalizeSortTimestamp(b.updated_at || b.created_at, b.batas_pembayaran).localeCompare(
        normalizeSortTimestamp(a.updated_at || a.created_at, a.batas_pembayaran)
      )
    );

  const overdueIds = new Set<number>();
  for (const t of overdueBills) {
    overdueIds.add(t.id);
    const invalidWa = !isValidWhatsAppContact(t.no_wa_wali ?? '');
    const ts = t.updated_at || t.created_at;
    items.push({
      id: `prio1-overdue-${t.id}`,
      priority: 1,
      priorityLabel: 'Prioritas Utama',
      category: 'Lewat Batas Bayar',
      title: `${t.nama_santri} (${t.kelas}) · ${t.jenis_tagihan}`,
      description: `Melewati jatuh tempo ${formatTanggalIndonesia(t.batas_pembayaran)}${
        invalidWa ? ' · Nomor WA wali perlu diperiksa' : ''
      }.`,
      amountLabel: formatRupiah(Number(t.sisa_nominal)),
      dateIso: String(ts || t.batas_pembayaran || '').slice(0, 10),
      createdAt: ts,
      sortTimestamp: normalizeSortTimestamp(ts, t.batas_pembayaran),
      route: 'tunggakan',
      santriId: t.santri_id,
    });
  }

  // Prioritas 1B: Permintaan verifikasi akun Wali Santri (KHUSUS ADMIN)
  const pendingWali = [...(params.waliRequests ?? [])]
    .filter((r) => r.status === 'menunggu')
    .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));

  for (const req of pendingWali) {
    const waliName = req.wali?.nama_lengkap || req.wali?.username || 'Wali Santri';
    const santriLabel = req.santri?.nama_santri
      ? `${req.santri.nama_santri} (${req.nomor_induk_input})`
      : `NIS ${req.nomor_induk_input}`;
    items.push({
      id: `prio1-wali-${req.id}`,
      priority: 1,
      priorityLabel: 'Prioritas Utama',
      category: 'Pengajuan Wali',
      title: `Verifikasi Akun Wali: ${waliName}`,
      description: `Permintaan penautan ke santri ${santriLabel}. Tinjau di Data Wali Santri.`,
      dateIso: String(req.created_at || '').slice(0, 10),
      createdAt: req.created_at,
      sortTimestamp: normalizeSortTimestamp(req.created_at),
      route: 'wali-list',
      santriId: req.santri?.id,
    });
  }

  // Prioritas 1C: Wali Santri baru mendaftar (KHUSUS ADMIN)
  const recentNewWali = [...(params.waliProfiles ?? [])]
    .filter(
      (w) =>
        w.role === 'wali_santri' &&
        (!w.created_at || isWithinRecentDays(w.created_at, refDate, 30))
    )
    .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))
    .slice(0, 8);

  for (const w of recentNewWali) {
    const waText = w.no_wa ? ` · WA ${w.no_wa}` : '';
    items.push({
      id: `prio1-new-wali-${w.id}`,
      priority: 1,
      priorityLabel: 'Prioritas Utama',
      category: 'Wali Baru Terdaftar',
      title: `Wali Santri Baru: ${w.nama_lengkap}`,
      description: `Akun @${w.username}${waText} baru mendaftar ke portal RANIA.`,
      dateIso: String(w.created_at || refDate).slice(0, 10),
      createdAt: w.created_at,
      sortTimestamp: normalizeSortTimestamp(w.created_at, refDate),
      route: 'wali-list',
    });
  }

  // Prioritas 1D: Pembayaran Wali menunggu verifikasi bukti transfer Admin
  const pendingPayments = [...params.pembayaran]
    .filter((p) => p.status_verifikasi === 'menunggu_verifikasi')
    .sort((a, b) =>
      normalizeSortTimestamp(b.created_at, b.tanggal_bayar).localeCompare(
        normalizeSortTimestamp(a.created_at, a.tanggal_bayar)
      )
    )
    .slice(0, 10);

  for (const p of pendingPayments) {
    items.push({
      id: `prio1-pending-pay-${p.id}`,
      priority: 1,
      priorityLabel: 'Prioritas Utama',
      category: 'Verifikasi Pembayaran',
      title: `Verifikasi Bayar: ${p.nama_santri} · ${p.jenis_pembayaran}`,
      description: `Pengajuan ${p.metode_pembayaran} dari Wali menunggu pemeriksaan bukti & persetujuan Admin.`,
      amountLabel: formatRupiah(Number(p.nominal)),
      dateIso: String(p.tanggal_bayar || p.created_at || '').slice(0, 10),
      createdAt: p.created_at,
      sortTimestamp: normalizeSortTimestamp(p.created_at, p.tanggal_bayar),
      route: 'pembayaran',
      santriId: p.santri_id,
    });
  }

  // Prioritas 2A: Tagihan mendekati tanggal jatuh tempo (0-7 hari)
  const approachingBills = unpaid
    .filter((t) => !overdueIds.has(t.id) && isApproachingDueDate(t, refDate, 7))
    .sort((a, b) => a.batas_pembayaran.localeCompare(b.batas_pembayaran))
    .slice(0, 8);

  const approachingIds = new Set<number>();
  for (const t of approachingBills) {
    approachingIds.add(t.id);
    const invalidWa = !isValidWhatsAppContact(t.no_wa_wali ?? '');
    const ts = t.updated_at || t.created_at;
    items.push({
      id: `prio2-soon-${t.id}`,
      priority: 2,
      priorityLabel: 'Perlu Tindakan',
      category: 'Mendekati Jatuh Tempo',
      title: `${t.nama_santri} (${t.kelas}) · ${t.jenis_tagihan}`,
      description: `Jatuh tempo ${formatTanggalIndonesia(t.batas_pembayaran)}${
        invalidWa ? ' · Nomor WA wali belum valid' : ' · Segera kirim pengingat'
      }.`,
      amountLabel: formatRupiah(Number(t.sisa_nominal)),
      dateIso: String(ts || t.batas_pembayaran || '').slice(0, 10),
      createdAt: ts,
      sortTimestamp: normalizeSortTimestamp(ts, t.batas_pembayaran),
      route: 'tunggakan',
      santriId: t.santri_id,
    });
  }

  // Prioritas 2B: Tagihan aktif dengan kontak WhatsApp tidak valid
  const invalidWaBills = unpaid
    .filter(
      (t) =>
        !overdueIds.has(t.id) &&
        !approachingIds.has(t.id) &&
        !isValidWhatsAppContact(t.no_wa_wali ?? '')
    )
    .sort((a, b) =>
      normalizeSortTimestamp(b.updated_at || b.created_at, b.batas_pembayaran).localeCompare(
        normalizeSortTimestamp(a.updated_at || a.created_at, a.batas_pembayaran)
      )
    );

  const invalidWaIds = new Set<number>();
  for (const t of invalidWaBills) {
    invalidWaIds.add(t.id);
    const waDisplay = (t.no_wa_wali ?? '').trim();
    const ts = t.updated_at || t.created_at;
    items.push({
      id: `prio2-wa-${t.id}`,
      priority: 2,
      priorityLabel: 'Perlu Tindakan',
      category: 'Kontak WA Tidak Valid',
      title: `${t.nama_santri} (${t.kelas}) · Kontak WA Wali`,
      description: waDisplay
        ? `Nomor WhatsApp "${waDisplay}" belum valid untuk pengingat ${t.jenis_tagihan}.`
        : `Nomor WhatsApp wali belum diisi untuk pengingat ${t.jenis_tagihan}.`,
      amountLabel: formatRupiah(Number(t.sisa_nominal)),
      dateIso: String(ts || t.batas_pembayaran || '').slice(0, 10),
      createdAt: ts,
      sortTimestamp: normalizeSortTimestamp(ts, t.batas_pembayaran),
      route: 'santri',
      santriId: t.santri_id,
    });
  }

  // Prioritas 2C: Pembayaran berstatus ditolak terbaru
  const rejectedPayments = [...params.pembayaran]
    .filter((p) => p.status_verifikasi === 'ditolak')
    .sort((a, b) =>
      normalizeSortTimestamp(b.created_at, b.tanggal_bayar).localeCompare(
        normalizeSortTimestamp(a.created_at, a.tanggal_bayar)
      )
    )
    .slice(0, 6);

  for (const p of rejectedPayments) {
    items.push({
      id: `prio2-rej-${p.id}`,
      priority: 2,
      priorityLabel: 'Perlu Tindakan',
      category: 'Pembayaran Ditolak',
      title: `${p.nama_santri} · ${p.jenis_pembayaran}`,
      description: p.alasan_penolakan
        ? `Verifikasi ditolak: ${truncateNotificationText(p.alasan_penolakan, 95)}`
        : `Pembayaran ${p.metode_pembayaran} perlu peninjauan ulang.`,
      amountLabel: formatRupiah(Number(p.nominal)),
      dateIso: String(p.tanggal_bayar || p.created_at || '').slice(0, 10),
      createdAt: p.created_at,
      sortTimestamp: normalizeSortTimestamp(p.created_at, p.tanggal_bayar),
      route: 'pembayaran',
      santriId: p.santri_id,
    });
  }

  // Prioritas 2D: Tagihan aktif lainnya
  const upcomingBills = unpaid
    .filter(
      (t) =>
        !overdueIds.has(t.id) &&
        !approachingIds.has(t.id) &&
        !invalidWaIds.has(t.id)
    )
    .sort((a, b) =>
      normalizeSortTimestamp(b.created_at || b.updated_at, b.batas_pembayaran).localeCompare(
        normalizeSortTimestamp(a.created_at || a.updated_at, a.batas_pembayaran)
      )
    )
    .slice(0, 6);

  for (const t of upcomingBills) {
    const ts = t.created_at || t.updated_at;
    items.push({
      id: `prio2-bill-${t.id}`,
      priority: 2,
      priorityLabel: 'Perlu Tindakan',
      category: 'Tagihan Aktif',
      title: `${t.nama_santri} (${t.kelas}) · ${t.jenis_tagihan}`,
      description: `Batas pembayaran ${formatTanggalIndonesia(t.batas_pembayaran)}.`,
      amountLabel: formatRupiah(Number(t.sisa_nominal)),
      dateIso: String(ts || t.batas_pembayaran || '').slice(0, 10),
      createdAt: ts,
      sortTimestamp: normalizeSortTimestamp(ts, t.batas_pembayaran),
      route: 'tunggakan',
      santriId: t.santri_id,
    });
  }

  // Prioritas 3A: Pengumuman Pondok terbaru
  const latestAnnouncements = [...params.pengumuman]
    .sort((a, b) =>
      normalizeSortTimestamp(b.created_at, b.tanggal).localeCompare(
        normalizeSortTimestamp(a.created_at, a.tanggal)
      )
    )
    .slice(0, 6);

  for (const ann of latestAnnouncements) {
    items.push({
      id: `prio3-ann-${ann.id}`,
      priority: 3,
      priorityLabel: 'Informasi',
      category: 'Pengumuman Pondok',
      title: ann.judul,
      description: `${ann.kategori} · ${truncateNotificationText(ann.isi, 105)}`,
      dateIso: String(ann.tanggal || ann.created_at || '').slice(0, 10),
      createdAt: ann.created_at,
      sortTimestamp: normalizeSortTimestamp(ann.created_at, ann.tanggal),
      route: 'pengumuman',
    });
  }

  // Prioritas 3B: Pembayaran terverifikasi sah terbaru
  const recentValidPayments = [...params.pembayaran]
    .filter((p) => p.status_verifikasi === 'sah')
    .sort((a, b) =>
      normalizeSortTimestamp(b.created_at, b.tanggal_bayar).localeCompare(
        normalizeSortTimestamp(a.created_at, a.tanggal_bayar)
      )
    )
    .slice(0, 6);

  for (const p of recentValidPayments) {
    items.push({
      id: `prio3-pay-${p.id}`,
      priority: 3,
      priorityLabel: 'Informasi',
      category: 'Pembayaran Terverifikasi',
      title: `${p.nama_santri} · ${p.jenis_pembayaran}`,
      description: `Pembayaran sah melalui ${p.metode_pembayaran}.`,
      amountLabel: formatRupiah(Number(p.nominal)),
      dateIso: String(p.tanggal_bayar || p.created_at || '').slice(0, 10),
      createdAt: p.created_at,
      sortTimestamp: normalizeSortTimestamp(p.created_at, p.tanggal_bayar),
      route: 'riwayat',
      santriId: p.santri_id,
    });
  }

  return items.sort(
    (a, b) =>
      b.sortTimestamp.localeCompare(a.sortTimestamp) ||
      a.priority - b.priority
  );
}

export type WaliNotificationTier = 1 | 2 | 3;

export interface WaliLoginNotification {
  id: string;
  tier: WaliNotificationTier;
  badgeLabel: string;
  category:
    | 'Pengumuman Pondok'
    | 'Informasi Tagihan'
    | 'Pembayaran Terbaru'
    | 'Mutasi Tabungan';
  title: string;
  description: string;
  amountLabel?: string;
  dateIso: string;
  createdAt?: string;
  sortTimestamp: string;
  isUrgent?: boolean;
  route: WaliRoute;
  santriId?: number;
}

/**
 * Menyusun daftar notifikasi terbaru dari Admin untuk Wali Santri (diurutkan tanggal terbaru).
 * Privasi ketat: tidak pernah menyertakan data permintaan verifikasi akun wali (khusus Admin),
 * dan data keuangan hanya berasal dari santri milik wali yang sedang login.
 */
export function buildWaliLoginNotifications(params: {
  pengumuman: Array<
    Pick<PengumumanPondok, 'id' | 'judul' | 'isi' | 'kategori' | 'tanggal' | 'created_at'>
  >;
  tunggakan?: Array<
    Pick<
      TunggakanRow,
      | 'id'
      | 'nama_santri'
      | 'jenis_tagihan'
      | 'keterangan'
      | 'sisa_nominal'
      | 'batas_pembayaran'
      | 'status_lunas'
      | 'status_pengiriman'
      | 'terakhir_dikirim'
      | 'created_at'
      | 'updated_at'
    > & { santri_id?: number }
  >;
  pembayaran?: Array<
    Pick<
      PembayaranRow,
      | 'id'
      | 'nama_santri'
      | 'jenis_pembayaran'
      | 'metode_pembayaran'
      | 'nominal'
      | 'tanggal_bayar'
      | 'status_verifikasi'
      | 'alasan_penolakan'
      | 'created_at'
    > & { santri_id?: number; diverifikasi_pada?: string | null }
  >;
  tabungan?: Array<
    Pick<
      TabunganTxRow,
      | 'id'
      | 'nama_santri'
      | 'jenis_transaksi'
      | 'nominal'
      | 'tanggal_transaksi'
      | 'keterangan'
      | 'created_at'
    > & { santri_id?: number }
  >;
  referenceDate?: string;
}): WaliLoginNotification[] {
  const refDate = params.referenceDate ?? new Date().toISOString().slice(0, 10);
  const items: WaliLoginNotification[] = [];

  // 1. Pengumuman umum resmi dari Admin (dapat diterima seluruh Wali Santri)
  const sortedAnnouncements = [...params.pengumuman]
    .sort((a, b) =>
      normalizeSortTimestamp(b.created_at, b.tanggal).localeCompare(
        normalizeSortTimestamp(a.created_at, a.tanggal)
      )
    )
    .slice(0, 10);

  for (const ann of sortedAnnouncements) {
    items.push({
      id: `wali-ann-${ann.id}`,
      tier: 1,
      badgeLabel: `Pengumuman · ${ann.kategori}`,
      category: 'Pengumuman Pondok',
      title: ann.judul,
      description: truncateNotificationText(ann.isi, 120) || 'Informasi resmi dari Pondok Pesantren.',
      dateIso: String(ann.tanggal || ann.created_at || '').slice(0, 10),
      createdAt: ann.created_at,
      sortTimestamp: normalizeSortTimestamp(ann.created_at, ann.tanggal),
      route: 'wali-dashboard',
    });
  }

  // 2. Informasi tagihan pribadi santri milik wali terkait
  const unpaid = [...(params.tunggakan ?? [])]
    .filter((t) => t.status_lunas !== 'lunas' && Number(t.sisa_nominal) > 0)
    .sort((a, b) =>
      normalizeSortTimestamp(
        b.updated_at || b.created_at,
        b.terakhir_dikirim || b.batas_pembayaran
      ).localeCompare(
        normalizeSortTimestamp(
          a.updated_at || a.created_at,
          a.terakhir_dikirim || a.batas_pembayaran
        )
      )
    )
    .slice(0, 10);

  for (const t of unpaid) {
    const overdue = isPastDueDate(t, refDate);
    const approaching = !overdue && isApproachingDueDate(t, refDate, 7);
    const newlyIssued =
      !overdue &&
      !approaching &&
      isWithinRecentDays(t.created_at, refDate, 14);
    const sentInfo =
      t.status_pengiriman === 'terkirim' && t.terakhir_dikirim
        ? ` · Pengingat dikirim ${formatTanggalIndonesia(t.terakhir_dikirim)}`
        : '';
    const dateBase = t.terakhir_dikirim || t.batas_pembayaran;
    const ts = t.updated_at || t.created_at;

    const notifId = overdue
      ? `wali-tag-overdue-${t.id}`
      : approaching
        ? `wali-tag-soon-${t.id}`
        : `wali-tag-${t.id}`;

    const badgeLabel = overdue
      ? 'Lewat Batas Bayar'
      : approaching
        ? 'Mendekati Jatuh Tempo'
        : t.status_pengiriman === 'terkirim'
          ? 'Pengingat Admin'
          : newlyIssued
            ? 'Tagihan Baru'
            : 'Tagihan Aktif';

    const statusPrefix = overdue
      ? 'Tagihan melewati batas pembayaran. '
      : approaching
        ? 'Tagihan segera jatuh tempo. '
        : newlyIssued
          ? 'Tagihan baru diterbitkan. '
          : '';

    items.push({
      id: notifId,
      tier: 2,
      badgeLabel,
      category: 'Informasi Tagihan',
      title: `${t.nama_santri} · ${t.jenis_tagihan}`,
      description: `${statusPrefix}${
        t.keterangan ? `${truncateNotificationText(t.keterangan, 65)}. ` : ''
      }Batas bayar ${formatTanggalIndonesia(t.batas_pembayaran)}${sentInfo}.`,
      amountLabel: formatRupiah(Number(t.sisa_nominal)),
      dateIso: String(dateBase || ts || '').slice(0, 10),
      createdAt: ts,
      sortTimestamp: normalizeSortTimestamp(ts, dateBase),
      isUrgent: overdue || approaching,
      route: 'wali-tunggakan',
      santriId: t.santri_id,
    });
  }

  // 3. Pembaruan pembayaran pribadi santri milik wali terkait
  const recentPayments = [...(params.pembayaran ?? [])]
    .sort((a, b) =>
      normalizeSortTimestamp(b.diverifikasi_pada || b.created_at, b.tanggal_bayar).localeCompare(
        normalizeSortTimestamp(a.diverifikasi_pada || a.created_at, a.tanggal_bayar)
      )
    )
    .slice(0, 10);

  for (const p of recentPayments) {
    const isSah = p.status_verifikasi === 'sah';
    const isPending = p.status_verifikasi === 'menunggu_verifikasi';
    const eventTs = p.diverifikasi_pada || p.created_at;
    items.push({
      id: `wali-pay-${p.id}-${p.status_verifikasi}`,
      tier: 3,
      badgeLabel: isSah
        ? 'Pembayaran Diverifikasi'
        : isPending
          ? 'Menunggu Verifikasi'
          : 'Pembayaran Ditolak',
      category: 'Pembayaran Terbaru',
      title: `${p.nama_santri} · ${p.jenis_pembayaran}`,
      description: isSah
        ? `Pembayaran melalui ${p.metode_pembayaran} telah diverifikasi sah oleh Admin.`
        : isPending
          ? `Pengajuan ${p.metode_pembayaran} telah diterima dan sedang diperiksa Admin pondok.`
          : `Ditolak Admin: ${truncateNotificationText(p.alasan_penolakan || 'Hubungi Admin pondok.', 85)}`,
      amountLabel: formatRupiah(Number(p.nominal)),
      dateIso: String(p.tanggal_bayar || eventTs || '').slice(0, 10),
      createdAt: eventTs,
      sortTimestamp: normalizeSortTimestamp(eventTs, p.tanggal_bayar),
      isUrgent: p.status_verifikasi === 'ditolak',
      route: 'wali-tunggakan',
      santriId: p.santri_id,
    });
  }

  // 4. Mutasi tabungan pribadi santri milik wali terkait
  const recentSavings = [...(params.tabungan ?? [])]
    .sort((a, b) =>
      normalizeSortTimestamp(b.created_at, b.tanggal_transaksi).localeCompare(
        normalizeSortTimestamp(a.created_at, a.tanggal_transaksi)
      )
    )
    .slice(0, 6);

  for (const tx of recentSavings) {
    const isDeposit = tx.jenis_transaksi === 'setoran';
    items.push({
      id: `wali-tab-${tx.id}`,
      tier: 3,
      badgeLabel: isDeposit ? 'Setoran Tabungan' : 'Penarikan Uang Saku',
      category: 'Mutasi Tabungan',
      title: `${tx.nama_santri ?? 'Santri'} · ${
        isDeposit ? 'Setoran Masuk' : 'Penarikan Saldo'
      }`,
      description:
        truncateNotificationText(tx.keterangan, 100) ||
        'Mutasi tabungan uang saku dicatat oleh Staf Administrasi.',
      amountLabel: `${isDeposit ? '+' : '-'}${formatRupiah(Number(tx.nominal))}`,
      dateIso: String(tx.tanggal_transaksi || tx.created_at || '').slice(0, 10),
      createdAt: tx.created_at,
      sortTimestamp: normalizeSortTimestamp(tx.created_at, tx.tanggal_transaksi),
      route: 'wali-tabungan',
      santriId: tx.santri_id,
    });
  }

  return items.sort(
    (a, b) =>
      b.sortTimestamp.localeCompare(a.sortTimestamp) ||
      a.tier - b.tier
  );
}

export function mapAdminNotifsToUnified(
  items: AdminPriorityNotification[]
): UnifiedNotificationItem[] {
  return items.map((item) => ({
    id: item.id,
    role: 'admin',
    priority: item.priority,
    badgeLabel: item.priorityLabel,
    category: item.category,
    title: item.title,
    description: item.description,
    amountLabel: item.amountLabel,
    dateIso: item.dateIso,
    createdAt: item.createdAt,
    sortTimestamp: item.sortTimestamp,
    isUrgent: item.priority === 1,
    route: item.route,
    santriId: item.santriId,
  }));
}

export function mapWaliNotifsToUnified(
  items: WaliLoginNotification[]
): UnifiedNotificationItem[] {
  return items.map((item) => ({
    id: item.id,
    role: 'wali_santri',
    priority: item.tier,
    badgeLabel: item.badgeLabel,
    category: item.category,
    title: item.title,
    description: item.description,
    amountLabel: item.amountLabel,
    dateIso: item.dateIso,
    createdAt: item.createdAt,
    sortTimestamp: item.sortTimestamp,
    isUrgent: item.isUrgent,
    route: item.route,
    santriId: item.santriId,
    openPengumumanModal: item.category === 'Pengumuman Pondok',
  }));
}

export function computeNotificationReadSummary(
  items: ReadonlyArray<{ id: string }>,
  readIds: ReadonlyArray<string> | ReadonlySet<string>
): {
  readSet: Set<string>;
  unreadItemsCount: number;
  readItemsCount: number;
} {
  const readSet = readIds instanceof Set ? new Set(readIds) : new Set(readIds);
  let unreadItemsCount = 0;
  let readItemsCount = 0;
  for (const item of items) {
    if (readSet.has(item.id)) {
      readItemsCount += 1;
    } else {
      unreadItemsCount += 1;
    }
  }
  return { readSet, unreadItemsCount, readItemsCount };
}

/**
 * Mengambil daftar kelas unik yang sudah dirapikan dan diurutkan secara natural
 * (mis. "Kelas 7A", "Kelas 7B", "Kelas 10A").
 */
export function extractSortedKelasOptions(
  rows: ReadonlyArray<{ kelas?: string | null }>
): string[] {
  const seen = new Map<string, string>();
  for (const row of rows) {
    const clean = String(row.kelas ?? '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.set(key, clean);
    }
  }
  return Array.from(seen.values()).sort((a, b) =>
    a.localeCompare(b, 'id', { numeric: true, sensitivity: 'base' })
  );
}

/**
 * Mengelompokkan daftar santri berdasarkan kelas terlebih dahulu,
 * lalu mengurutkan nama santri secara alfabetis di tiap kelas.
 */
export function groupSantriByKelas<
  T extends { kelas?: string | null; nama_santri: string },
>(rows: ReadonlyArray<T>): Array<{ kelas: string; items: T[] }> {
  const buckets = new Map<string, { kelas: string; items: T[] }>();
  for (const row of rows) {
    const label = String(row.kelas ?? '').trim() || 'Tanpa Kelas';
    const key = label.toLowerCase();
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { kelas: label, items: [] };
      buckets.set(key, bucket);
    }
    bucket.items.push(row);
  }

  return Array.from(buckets.values())
    .sort((a, b) => {
      if (a.kelas === 'Tanpa Kelas') return 1;
      if (b.kelas === 'Tanpa Kelas') return -1;
      return a.kelas.localeCompare(b.kelas, 'id', {
        numeric: true,
        sensitivity: 'base',
      });
    })
    .map((group) => ({
      kelas: group.kelas,
      items: [...group.items].sort((a, b) =>
        a.nama_santri.localeCompare(b.nama_santri, 'id', {
          sensitivity: 'base',
        })
      ),
    }));
}

/**
 * Menyaring daftar santri berdasarkan filter kelas (opsional) dan kata kunci pencarian.
 */
export function filterSantriByKelasAndQuery<
  T extends {
    nomor_induk?: string | null;
    nama_santri: string;
    nama_wali?: string | null;
    kelas?: string | null;
  },
>(rows: ReadonlyArray<T>, kelasFilter: string, query: string): T[] {
  const targetKelas = kelasFilter.trim().toLowerCase();
  const term = query.trim().toLowerCase();

  return rows.filter((s) => {
    const rowKelas = String(s.kelas ?? '').trim().toLowerCase();
    const matchKelas = !targetKelas || rowKelas === targetKelas;
    if (!matchKelas) return false;
    if (!term) return true;
    return (
      s.nama_santri.toLowerCase().includes(term) ||
      String(s.nomor_induk ?? '').toLowerCase().includes(term) ||
      String(s.nama_wali ?? '').toLowerCase().includes(term) ||
      rowKelas.includes(term)
    );
  });
}

/**
 * Validasi format PIN Login Wali Santri (tepat 6 digit angka).
 */
export function isValidSixDigitPin(pin: string): boolean {
  return /^\d{6}$/.test(pin);
}

/**
 * Menambahkan 1 digit angka (0–9) ke input PIN maksimal 6 digit.
 */
export function appendPinDigit(currentPin: string, digit: string): string {
  const cleanCurrent = currentPin.replace(/\D/g, '').slice(0, 6);
  if (cleanCurrent.length >= 6) return cleanCurrent;
  const cleanDigit = digit.replace(/\D/g, '').slice(0, 1);
  if (!cleanDigit) return cleanCurrent;
  return `${cleanCurrent}${cleanDigit}`;
}

/**
 * Menghapus digit terakhir dari input PIN 6 angka.
 */
export function removeLastPinDigit(currentPin: string): string {
  const cleanCurrent = currentPin.replace(/\D/g, '').slice(0, 6);
  return cleanCurrent.slice(0, -1);
}

