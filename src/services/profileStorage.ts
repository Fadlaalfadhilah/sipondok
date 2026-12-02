import { requireSupabase, supabase } from '../lib/supabase';

export const MAX_PROFILE_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB
export const AVATARS_BUCKET = 'avatars';

export const ACCEPTED_PHOTO_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

export const ACCEPTED_PHOTO_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];

export interface PhotoValidationResult {
  ok: boolean;
  error?: string;
}

export interface PhotoStorageUploadResult {
  storagePath: string;
  signedUrl: string;
}

const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();

export function isDirectImageUrl(value: string | null | undefined): boolean {
  if (!value) return false;
  return (
    value.startsWith('http://') ||
    value.startsWith('https://') ||
    value.startsWith('data:image/') ||
    value.startsWith('blob:')
  );
}

export function validateProfilePhotoFile(file: File): PhotoValidationResult {
  const lowerName = file.name.toLowerCase();
  const hasAllowedExt = ACCEPTED_PHOTO_EXTENSIONS.some((ext) =>
    lowerName.endsWith(ext)
  );
  const hasAllowedMime =
    !file.type || ACCEPTED_PHOTO_MIME_TYPES.has(file.type.toLowerCase());

  if (!hasAllowedExt || !hasAllowedMime) {
    return {
      ok: false,
      error:
        'Format file tidak didukung. Gunakan gambar berformat JPG, JPEG, PNG, atau WEBP.',
    };
  }

  if (file.size <= 0) {
    return {
      ok: false,
      error: 'File gambar kosong atau tidak dapat dibaca.',
    };
  }

  if (file.size > MAX_PROFILE_PHOTO_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    return {
      ok: false,
      error: `Ukuran file (${mb} MB) melebihi batas maksimal 5 MB.`,
    };
  }

  return { ok: true };
}

export function readImageFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca file gambar sebagai pratinjau.'));
      }
    };
    reader.onerror = () => {
      reject(new Error('Terjadi kesalahan saat membaca file gambar dari perangkat.'));
    };
    reader.readAsDataURL(file);
  });
}

function getSafeExtension(file: File): string {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? 'jpg';
  if (ext === 'jpeg' || ext === 'jpg' || ext === 'png' || ext === 'webp') {
    return ext;
  }
  return 'jpg';
}

export function buildAvatarStoragePath(
  entityType: 'user' | 'santri',
  entityId: string | number,
  fileNameOrExt = 'jpg'
): string {
  const folder = entityType === 'user' ? 'users' : 'santri';
  const ext = fileNameOrExt.includes('.')
    ? fileNameOrExt.split('.').pop()?.toLowerCase() || 'jpg'
    : fileNameOrExt.toLowerCase();
  const suffix = Math.random().toString(36).slice(2, 8);
  return `${folder}/${String(entityId)}/${Date.now()}-${suffix}.${ext}`;
}

export async function uploadAvatarToSupabase(
  file: File,
  options: { entityType: 'user' | 'santri'; entityId: string | number }
): Promise<PhotoStorageUploadResult> {
  const validation = validateProfilePhotoFile(file);
  if (!validation.ok) {
    throw new Error(validation.error ?? 'File foto tidak valid.');
  }

  const client = requireSupabase();
  const ext = getSafeExtension(file);
  const storagePath = buildAvatarStoragePath(
    options.entityType,
    options.entityId,
    ext
  );

  const { error: uploadErr } = await client.storage
    .from(AVATARS_BUCKET)
    .upload(storagePath, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type || 'image/jpeg',
    });

  if (uploadErr) {
    const rawMsg = uploadErr.message || '';
    if (rawMsg.toLowerCase().includes('bucket not found')) {
      throw new Error(
        "Bucket Storage 'avatars' belum ditemukan di project Supabase aktif. Buat bucket privat bernama 'avatars' di menu Storage Supabase."
      );
    }
    if (
      rawMsg.toLowerCase().includes('row-level security') ||
      rawMsg.toLowerCase().includes('unauthorized') ||
      rawMsg.toLowerCase().includes('permission')
    ) {
      throw new Error(
        "Izin unggah ke bucket 'avatars' ditolak oleh Storage Policy. Jalankan policy Storage dari supabase/migrations/202611300002_avatars_storage_policies.sql."
      );
    }
    throw new Error(`Gagal mengunggah foto ke Supabase Storage: ${rawMsg}`);
  }

  const signedUrl = (await resolveAvatarUrl(storagePath)) ?? '';
  return {
    storagePath,
    signedUrl,
  };
}

export async function removeAvatarFromSupabase(
  storagePath: string | null | undefined
): Promise<void> {
  if (!storagePath || isDirectImageUrl(storagePath) || !supabase) return;
  signedUrlCache.delete(storagePath);
  await supabase.storage.from(AVATARS_BUCKET).remove([storagePath]);
}

export async function resolveAvatarUrl(
  pathOrUrl: string | null | undefined
): Promise<string | null> {
  if (!pathOrUrl) return null;
  if (isDirectImageUrl(pathOrUrl)) return pathOrUrl;
  if (!supabase) return null;

  const cached = signedUrlCache.get(pathOrUrl);
  if (cached && cached.expiresAt > Date.now() + 60_000) {
    return cached.url;
  }

  const { data, error } = await supabase.storage
    .from(AVATARS_BUCKET)
    .createSignedUrl(pathOrUrl, 3600);

  if (error || !data?.signedUrl) {
    return null;
  }

  signedUrlCache.set(pathOrUrl, {
    url: data.signedUrl,
    expiresAt: Date.now() + 3600 * 1000,
  });

  return data.signedUrl;
}

export function getAvatarInitials(name: string): string {
  const cleaned = name
    .replace(/^\s*(?:ust\.?|ustadz|bpk\.?|bapak|ibu|hj\.?|h\.?)\s+/i, ' ')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    const fallback = name.trim().charAt(0);
    return fallback ? fallback.toUpperCase() : 'S';
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const AVATAR_TONES = [
  'bg-emerald-700 text-white border-emerald-600/40',
  'bg-teal-700 text-white border-teal-600/40',
  'bg-emerald-800 text-amber-100 border-emerald-700/50',
  'bg-cyan-800 text-white border-cyan-700/40',
  'bg-amber-700 text-white border-amber-600/40',
  'bg-slate-700 text-emerald-100 border-slate-600/50',
] as const;

export function getDeterministicAvatarTone(seed: string | number): string {
  const str = String(seed || 'sipondok');
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}
