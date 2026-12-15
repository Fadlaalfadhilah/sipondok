export type DbUserRole = 'admin' | 'wali_santri';

export type AdminRoute =
  | 'dashboard'
  | 'santri'
  | 'wali-list'
  | 'pembayaran'
  | 'tunggakan'
  | 'tabungan'
  | 'laporan'
  | 'riwayat'
  | 'pengumuman'
  | 'tentang-pondok'
  | 'pengguna'
  | 'profil'
  | 'pengaturan-whatsapp'
  | 'pengaturan-supabase'
  | 'panduan-supabase'
  | 'rencana-apsi';

export type WaliRoute =
  | 'wali-dashboard'
  | 'wali-tunggakan'
  | 'wali-tabungan'
  | 'wali-tentang-pondok'
  | 'wali-profil';

export type AppRoute = AdminRoute | WaliRoute;

export interface AuthUser {
  id: string;
  nama_lengkap: string;
  username: string;
  no_wa: string | null;
  role: DbUserRole;
  email?: string | null;
  jabatan?: string | null;
  foto_profil?: string | null;
  foto_profil_path?: string | null;
  has_pin?: boolean;
  created_at?: string;
}

export interface MonthlyChartPoint {
  bulan: string;
  pembayaran: number;
  tunggakan: number;
}

export interface AgendaAdministrasiItem {
  id: string;
  tanggal: string;
  judul: string;
  kategori: 'Pembayaran' | 'Pengingat' | 'Tabungan' | 'Agenda Pondok';
  status: 'mendatang' | 'hari-ini' | 'selesai';
}

export interface PengumumanPondok {
  id: string;
  tanggal: string;
  judul: string;
  isi: string;
  kategori: 'Informasi' | 'Pembayaran' | 'Kegiatan';
  created_at?: string;
}

export interface SupabaseStatus {
  configured: boolean;
  connected: boolean;
  config: {
    supabaseHost: string;
    hasAnonKey: boolean;
    hasServiceRoleKey: boolean;
  };
  tablesFound: string[];
  missingTables: string[];
  avatarsBucketReady: boolean;
  avatarsBucketError?: string;
  needsAdminSetup: boolean;
  configSync?: {
    urlMismatch: boolean;
    anonKeyMismatch: boolean;
    anonGatewayOk: boolean;
    anonGatewayError?: string;
    serviceRoleHealthy: boolean;
    serviceRoleKeyKind?: string;
    serviceRoleError?: string;
    secretsToUpdate?: string[];
  };
  error?: string;
}

export type ClientTableCheckStatus =
  | 'ready'
  | 'rls_protected'
  | 'missing'
  | 'error';

export interface ClientTableProbe {
  table: string;
  status: ClientTableCheckStatus;
  detail: string;
  purpose: string;
  keyColumns: string;
}

export interface ClientSupabaseDiagnostics {
  checkedAt: string;
  urlStatus: {
    ok: boolean;
    configured: boolean;
    host: string;
    normalizedUrl: string;
    message: string;
  };
  keyStatus: {
    ok: boolean;
    configured: boolean;
    maskedKey: string;
    isForbiddenSecret: boolean;
    message: string;
  };
  connectionStatus: {
    ok: boolean;
    latencyMs: number | null;
    message: string;
    solution?: string;
  };
  authStatus: {
    ok: boolean;
    authenticated: boolean;
    userEmail: string | null;
    message: string;
    solution?: string;
  };
  databaseStatus: {
    ok: boolean;
    readyCount: number;
    missingCount: number;
    errorCount: number;
    tables: ClientTableProbe[];
    message: string;
    solution?: string;
  };
  overallConnected: boolean;
  allRequiredTablesExist: boolean;
}

export type StatusAktifSantri = 'aktif' | 'lulus' | 'nonaktif';

export interface SantriRow {
  id: number;
  nomor_induk: string;
  nama_santri: string;
  kelas: string;
  nama_wali: string;
  no_wa_wali: string;
  wali_user_id: string | null;
  saldo_tabungan: number;
  status_aktif: StatusAktifSantri;
  wali_username?: string | null;
  wali_akun_nama?: string | null;
  kode_verifikasi?: string | null;
  kode_verifikasi_dibuat_pada?: string | null;
  foto_santri?: string | null;
  foto_santri_path?: string | null;
  created_at: string;
  updated_at: string;
}

export type JenisTagihan =
  | 'Pembayaran 4 Bulanan'
  | 'Daftar Ulang Tahunan'
  | 'Kegiatan Panggung'
  | 'Ujian'
  | 'Lainnya';

export type StatusLunas = 'belum_lunas' | 'sebagian' | 'lunas';
export type StatusPengiriman =
  | 'belum_dikirim'
  | 'antrean'
  | 'terkirim'
  | 'gagal_kontak';

export interface TunggakanRow {
  id: number;
  santri_id: number;
  jenis_tagihan: JenisTagihan;
  keterangan: string;
  nominal_tagihan: number;
  sisa_nominal: number;
  batas_pembayaran: string;
  status_lunas: StatusLunas;
  status_pengiriman: StatusPengiriman;
  terakhir_dikirim: string | null;
  nomor_induk: string;
  nama_santri: string;
  kelas: string;
  nama_wali?: string;
  no_wa_wali?: string;
  status_aktif?: StatusAktifSantri;
  created_at?: string;
  updated_at?: string;
}

export type MetodePembayaran =
  | 'Tunai'
  | 'Transfer BSI'
  | 'Virtual Account BSI';
export type StatusVerifikasi = 'menunggu_verifikasi' | 'sah' | 'ditolak';

export interface RekeningBsiSetting {
  nama_bank: string;
  nomor_rekening: string;
  atas_nama: string;
  keterangan: string;
  updated_at?: string | null;
  migrationRequired?: boolean;
}

export interface PembayaranRow {
  id: number;
  nomor_kuitansi: string;
  santri_id: number;
  tunggakan_id: number | null;
  jenis_pembayaran: string;
  metode_pembayaran: MetodePembayaran;
  nominal: number;
  tanggal_bayar: string;
  status_verifikasi: StatusVerifikasi;
  alasan_penolakan: string | null;
  bukti_transfer?: string | null;
  catatan_wali?: string | null;
  diverifikasi_oleh?: string | null;
  diverifikasi_pada?: string | null;
  dicatat_oleh: string;
  nama_petugas?: string;
  nomor_induk: string;
  nama_santri: string;
  kelas: string;
  created_at: string;
}

export interface TabunganSummaryRow {
  id: number;
  nomor_induk: string;
  nama_santri: string;
  kelas: string;
  status_aktif: StatusAktifSantri;
  saldo_ledger: number;
  saldo_cache: number;
  terakhir_transaksi: string | null;
}

export type JenisTransaksiTabungan = 'setoran' | 'penarikan';

export interface TabunganTxRow {
  id: number;
  santri_id: number;
  jenis_transaksi: JenisTransaksiTabungan;
  nominal: number;
  saldo_sebelumnya: number;
  saldo_baru: number;
  tanggal_transaksi: string;
  keterangan: string | null;
  dicatat_oleh: string;
  nama_petugas?: string;
  nomor_induk?: string;
  nama_santri?: string;
  kelas?: string;
  created_at?: string;
}

export type WhatsAppDeliveryStatus =
  | 'queued'
  | 'sent'
  | 'delivered'
  | 'read'
  | 'failed'
  | 'legacy';

export interface LogPengirimanRow {
  id: number;
  tunggakan_id: number;
  santri_id: number;
  no_wa_tujuan: string;
  tipe_pesan: 'informasi_bulanan' | 'pengingat_otomatis';
  isi_pesan: string;
  status_kirim: 'antrean' | 'terkirim' | 'gagal';
  delivery_status?: WhatsAppDeliveryStatus;
  meta_message_id?: string | null;
  template_name?: string | null;
  batch_id?: string | null;
  sent_at?: string | null;
  delivered_at?: string | null;
  read_at?: string | null;
  failed_at?: string | null;
  catatan_error: string | null;
  dikirim_pada: string;
  nomor_induk: string;
  nama_santri: string;
  kelas?: string;
  jenis_tagihan: string;
}

export interface WhatsAppSettingsConfig {
  template_name: string;
  template_language: string;
  catatan_kepatuhan: string;
  batch_size: number;
  updated_at?: string | null;
}

export interface WhatsAppIntegrationStatus {
  configured: boolean;
  readyToSend: boolean;
  webhookVerifyReady: boolean;
  webhookSignatureProtected: boolean;
  apiVersion: string;
  defaultTemplateName: string;
  defaultTemplateLanguage: string;
  hasAccessToken: boolean;
  hasPhoneNumberId: boolean;
  hasBusinessAccountId: boolean;
  hasAppSecret: boolean;
  hasVerifyToken: boolean;
  maskedPhoneNumberId: string | null;
  maskedBusinessAccountId: string | null;
  webhookCallbackUrl: string;
  missingSecrets: string[];
  migrationRequired: boolean;
  settings: WhatsAppSettingsConfig;
  stats: {
    queued: number;
    sent: number;
    delivered: number;
    read: number;
    failed: number;
    legacy: number;
  };
  liveHealth?: {
    ok: boolean;
    displayPhoneNumber?: string;
    verifiedName?: string;
    qualityRating?: string;
    status?: string;
    error?: string;
  };
}

export interface WhatsAppEnqueueResponse {
  ok: boolean;
  batchId: string;
  readyToSend: boolean;
  missingSecrets: string[];
  queuedCount: number;
  invalidContactCount: number;
  skippedDuplicateCount: number;
  skippedPaidCount: number;
  queuedLogIds: number[];
}

export interface WhatsAppProcessQueueResponse {
  ok: boolean;
  processedCount: number;
  sentCount: number;
  failedCount: number;
  remainingQueued: number;
  results: Array<{
    logId: number;
    status: 'sent' | 'failed';
    metaMessageId?: string;
    error?: string;
  }>;
}

export interface WhatsAppRetryResponse {
  ok: boolean;
  dispatched: boolean;
  status?: 'sent' | 'failed';
  metaMessageId?: string;
  queuedLogId: number;
  missingSecrets?: string[];
  message?: string;
  error?: string;
}

export interface AdminDashboardStats {
  total_santri: number;
  total_aktif: number;
  total_saldo_tabungan: number;
  total_transaksi_pembayaran: number;
  total_pembayaran_sah: number;
  jumlah_tunggakan_aktif: number;
  jumlah_lewat_batas: number;
  total_sisa_tunggakan: number;
}

export interface WaliAnakSummary {
  id: number;
  nomor_induk: string;
  nama_santri: string;
  kelas: string;
  nama_wali: string;
  no_wa_wali: string;
  status_aktif: StatusAktifSantri;
  saldo_tabungan: number;
  terakhir_tabungan: string | null;
  foto_santri?: string | null;
  foto_santri_path?: string | null;
}

export type StatusPengajuanWali = 'menunggu' | 'disetujui' | 'ditolak';
export type MetodeVerifikasiWali = 'kode_verifikasi' | 'persetujuan_admin';

export interface WaliLinkRequest {
  id: number;
  wali_user_id: string;
  santri_id: number | null;
  nomor_induk_input: string;
  metode_verifikasi: MetodeVerifikasiWali;
  kode_terverifikasi: boolean;
  status: StatusPengajuanWali;
  catatan_wali: string | null;
  catatan_admin: string | null;
  diproses_oleh: string | null;
  diproses_pada: string | null;
  created_at: string;
  updated_at: string;
  wali?: {
    id: string;
    nama_lengkap: string;
    username: string;
    email: string | null;
    no_wa: string | null;
  } | null;
  santri?: {
    id: number;
    nomor_induk: string;
    nama_santri: string;
    kelas: string;
    nama_wali: string;
    no_wa_wali: string;
    wali_user_id: string | null;
  } | null;
}

export interface WaliSantriOption {
  id: number;
  nomor_induk: string;
  nama_santri: string;
  kelas: string;
  already_linked: boolean;
}

export interface GoogleAuthStatus {
  googleEnabled: boolean;
  serverGoogleEnabled: boolean;
  supabaseGoogleEnabled: boolean;
  supabaseHost: string;
  supabaseCallbackUrl: string | null;
  appCallbackUrl: string;
}

export interface UnifiedNotificationItem {
  id: string;
  role: DbUserRole;
  priority: 1 | 2 | 3;
  badgeLabel: string;
  category: string;
  title: string;
  description: string;
  amountLabel?: string;
  dateIso: string;
  createdAt?: string;
  sortTimestamp: string;
  isUrgent?: boolean;
  route: AppRoute;
  santriId?: number;
  openPengumumanModal?: boolean;
}

export interface NotificationFeedResponse {
  role: DbUserRole;
  items: UnifiedNotificationItem[];
  readIds: string[];
  migrationRequired?: boolean;
  serverTime: string;
}
