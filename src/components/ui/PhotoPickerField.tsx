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
            ? 'flex-col gap-3.5 sm:flex-row sm:items-center'
            : 'flex-col items-center gap-3.5 text-center'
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
            className="luxury-btn-emerald absolute bottom-0 right-0 inline-flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#FFFDF8] shadow-sm dark:border-[#123D32]"
          >
            <Camera className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div
          className={`min-w-0 flex-1 space-y-2 ${
            compact ? '' : 'flex w-full flex-col items-center'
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
              className="luxury-btn-outline inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold disabled:opacity-60"
            >
              <ImagePlus className="h-3.5 w-3.5 shrink-0 text-[#123D32] dark:text-[#C6A66B]" aria-hidden="true" />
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
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-[#762F3B]/35 bg-[#FFFDF8] px-3 py-2 text-xs font-semibold text-[#762F3B] transition-colors hover:bg-[#762F3B]/10 disabled:opacity-60 dark:border-[#A14A58]/50 dark:bg-[#0B261F] dark:text-[#E89AA6]"
              >
                <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Hapus Foto</span>
              </button>
            )}
          </div>

          <p className="text-[11px] leading-relaxed text-[#5A5C52] dark:text-[#C9C2B0]">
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
          className="flex items-start gap-2 rounded-xl border border-[#762F3B]/40 bg-[#762F3B]/10 px-3 py-2 text-xs text-[#762F3B] dark:text-[#E89AA6]"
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
          <div className="luxury-surface-soft flex items-center gap-3 rounded-xl p-3.5">
            <UserAvatar
              name={name || 'Pengguna'}
              src={null}
              seed={seed ?? name}
              size="md"
              alt="Pratinjau avatar default"
            />
            <div className="min-w-0 text-xs">
              <p className="font-bold text-[#252822] dark:text-[#F8F5ED]">
                Avatar Default ({name})
              </p>
              <p className="mt-0.5 text-[#5A5C52] dark:text-[#C9C2B0]">
                Tampilan akan kembali memakai avatar inisial seperti pratinjau di samping.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#E5DCCB] pt-4 dark:border-[#C6A66B]/20">
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(false)}
              className="luxury-btn-outline rounded-xl px-3.5 py-2 text-xs font-semibold"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleConfirmRemove}
              className="luxury-btn-burgundy inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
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
