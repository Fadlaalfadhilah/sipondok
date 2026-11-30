import type {
  JenisTransaksiTabungan,
  MonthlyChartPoint,
  PembayaranRow,
  SantriRow,
  TunggakanRow,
} from '../types/sipondok';

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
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
 * Validasi nomor WhatsApp sederhana untuk pengiriman informasi tunggakan (UC-06 6a).
 */
export function isValidWhatsAppContact(phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  return (
    (digits.startsWith('08') && digits.length >= 10 && digits.length <= 15) ||
    (digits.startsWith('62') && digits.length >= 11 && digits.length <= 15)
  );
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
