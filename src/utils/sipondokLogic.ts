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
    items.push({
      id: `pay-${p.id}`,
      kind: 'pembayaran',
      title: `${p.nama_santri} · ${p.jenis_pembayaran}`,
      subtitle: `${p.metode_pembayaran} (${p.status_verifikasi === 'sah' ? 'Terverifikasi Sah' : 'Ditolak'})`,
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

