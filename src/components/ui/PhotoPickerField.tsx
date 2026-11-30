import { useRef, useState, type ChangeEvent } from 'react';
import { AlertCircle, Camera, ImagePlus, Trash2 } from 'lucide-react';
import {
  readImageFileAsDataUrl,
  validateProfilePhotoFile,
} from '../../services/profileStorage';
import { ModalDrawer } from './ModalDrawer';
import { UserAvatar } from './UserAvatar';

interface PhotoPickerFieldProps {
  name: string;
  seed?: string | number;
  currentPhoto: string | null | undefined;
  stagedPhoto: string | null | undefined;
  hasUnsavedPhotoChange?: boolean;
  onStagePhoto: (nextPhoto: string | null, file?: File | null) => void;
  entityLabel?: string;
  entityType?: 'user' | 'santri';
  entityId?: string | number;
  compact?: boolean;
}

export function PhotoPickerField({
  name,
  seed,
  currentPhoto,
  stagedPhoto,
  hasUnsavedPhotoChange = false,
  onStagePhoto,
  entityLabel = 'Foto Profil',
  compact = false,
}: PhotoPickerFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [reading, setReading] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const displayedPhoto =
    stagedPhoto !== undefined ? stagedPhoto : currentPhoto ?? null;
  const hasPhoto = Boolean(displayedPhoto && displayedPhoto.trim().length > 0);

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg('');
    setReading(true);
    try {
      const validation = validateProfilePhotoFile(file);
      if (!validation.ok) {
        throw new Error(validation.error ?? 'File foto tidak valid.');
      }
      const previewUrl = await readImageFileAsDataUrl(file);
      onStagePhoto(previewUrl, file);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal memuat gambar yang dipilih dari galeri.'
      );
    } finally {
      setReading(false);
    }
  }

  function handleTriggerPick() {
    setErrorMsg('');
    inputRef.current?.click();
  }

  function handleConfirmRemove() {
    setErrorMsg('');
    onStagePhoto(null, null);
    setConfirmDeleteOpen(false);
  }

  return (
    <div className="space-y-3">
      <input
        ref={inputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        onChange={handleFileChange}
        className="sr-only"
        aria-label={`Unggah ${entityLabel} dari galeri`}
      />

      <div
        className={`flex ${
          compact
            ? 'flex-col sm:flex-row sm:items-center gap-3.5'
            : 'flex-col items-center text-center gap-3.5'
        }`}
      >
        <div className="relative shrink-0">
          <UserAvatar
            name={name || 'Pengguna'}
            src={displayedPhoto}
            seed={seed ?? name}
            size={compact ? 'lg' : 'xl'}
            alt={`Pratinjau ${entityLabel} ${name}`}
          />
          <button
            type="button"
            onClick={handleTriggerPick}
            disabled={reading}
            aria-label={hasPhoto ? `Ganti ${entityLabel}` : `Pilih ${entityLabel}`}
            title={hasPhoto ? 'Ganti Foto' : 'Pilih Foto dari Galeri'}
            className="absolute bottom-0 right-0 inline-flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-emerald-700 text-white shadow-sm hover:bg-emerald-800 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-slate-900"
          >
            <Camera className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div
          className={`min-w-0 flex-1 space-y-2 ${
            compact ? '' : 'w-full flex flex-col items-center'
          }`}
        >
          <div
            className={`flex flex-wrap items-center gap-2 ${
              compact ? '' : 'justify-center'
            }`}
          >
            <button
              type="button"
              onClick={handleTriggerPick}
              disabled={reading}
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/80 px-3.5 py-2 text-xs font-medium text-emerald-800 hover:bg-emerald-100 transition-colors disabled:opacity-60 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-900/50"
            >
              <ImagePlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                {reading
                  ? 'Memproses...'
                  : hasPhoto
                    ? 'Ganti Foto'
                    : 'Pilih Foto dari Galeri'}
              </span>
            </button>

            {hasPhoto && (
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                disabled={reading}
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 transition-colors disabled:opacity-60 dark:border-rose-800/70 dark:bg-slate-900 dark:text-rose-400 dark:hover:bg-rose-950/40"
              >
                <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Hapus Foto</span>
              </button>
            )}
          </div>

          <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            Format JPG, JPEG, PNG, atau WEBP (maks. 5 MB).
            {hasUnsavedPhotoChange
              ? ' Pratinjau baru siap — klik Simpan Perubahan untuk mengunggah ke Supabase Storage.'
              : hasPhoto
                ? ' Foto tersimpan aman di Supabase Storage.'
                : ' Belum ada foto; menampilkan avatar inisial default.'}
          </p>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      <ModalDrawer
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        title={`Hapus ${entityLabel}?`}
        subtitle="Foto akan dihapus saat perubahan disimpan dan kembali menggunakan avatar default."
        variant="modal"
      >
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
            <UserAvatar
              name={name || 'Pengguna'}
              src={null}
              seed={seed ?? name}
              size="md"
              alt="Pratinjau avatar default"
            />
            <div className="min-w-0 text-xs">
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                Avatar Default ({name})
              </p>
              <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                Tampilan akan kembali memakai avatar inisial seperti pratinjau di samping.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(false)}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleConfirmRemove}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-4 py-2 text-xs font-medium text-white hover:bg-rose-800 transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Ya, Hapus Foto</span>
            </button>
          </div>
        </div>
      </ModalDrawer>
    </div>
  );
}
