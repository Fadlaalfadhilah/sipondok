import type { AuthUser } from '../types/sipondok';

export const RECOGNIZED_WALI_DEVICE_STORAGE_KEY =
  'sipondok_recognized_wali_device_v1';

export interface RecognizedWaliDevice {
  userId: string;
  nama_lengkap: string;
  identifier: string;
  updatedAt: string;
}

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readRecognizedWaliDevice(
  storage?: StorageLike | null
): RecognizedWaliDevice | null {
  const store = resolveStorage(storage);
  if (!store) return null;
  try {
    const raw = store.getItem(RECOGNIZED_WALI_DEVICE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RecognizedWaliDevice> | null;
    if (
      !parsed ||
      typeof parsed.userId !== 'string' ||
      !parsed.userId.trim() ||
      typeof parsed.nama_lengkap !== 'string' ||
      !parsed.nama_lengkap.trim() ||
      typeof parsed.identifier !== 'string' ||
      !parsed.identifier.trim()
    ) {
      return null;
    }
    return {
      userId: parsed.userId.trim(),
      nama_lengkap: parsed.nama_lengkap.trim(),
      identifier: parsed.identifier.trim(),
      updatedAt:
        typeof parsed.updatedAt === 'string' && parsed.updatedAt.trim()
          ? parsed.updatedAt
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveRecognizedWaliDevice(
  user: Pick<AuthUser, 'id' | 'role' | 'nama_lengkap' | 'username' | 'email'>,
  storage?: StorageLike | null
): RecognizedWaliDevice | null {
  if (user.role !== 'wali_santri') return null;
  const identifier = (user.email ?? '').trim() || (user.username ?? '').trim();
  const nama = (user.nama_lengkap ?? '').trim();
  const userId = (user.id ?? '').trim();
  if (!userId || !nama || !identifier) return null;

  const record: RecognizedWaliDevice = {
    userId,
    nama_lengkap: nama,
    identifier,
    updatedAt: new Date().toISOString(),
  };

  const store = resolveStorage(storage);
  if (store) {
    try {
      store.setItem(
        RECOGNIZED_WALI_DEVICE_STORAGE_KEY,
        JSON.stringify(record)
      );
    } catch {
      // Abaikan jika penyimpanan browser penuh atau diblokir
    }
  }
  return record;
}

export function clearRecognizedWaliDevice(storage?: StorageLike | null): void {
  const store = resolveStorage(storage);
  if (!store) return;
  try {
    store.removeItem(RECOGNIZED_WALI_DEVICE_STORAGE_KEY);
  } catch {
    // Abaikan
  }
}
