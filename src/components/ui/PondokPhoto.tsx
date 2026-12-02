import { useState } from 'react';
import { Building2 } from 'lucide-react';

interface PondokPhotoProps {
  src: string;
  alt: string;
  className?: string;
  imgClassName?: string;
  fallbackLabel?: string;
  decorative?: boolean;
  priority?: boolean;
}

export function PondokPhoto({
  src,
  alt,
  className = '',
  imgClassName = 'h-full w-full object-cover object-center',
  fallbackLabel = "Pondok Pesantren Ulumul Qur'an Putra",
  decorative = false,
  priority = false,
}: PondokPhotoProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        aria-hidden={decorative || undefined}
        className={`flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-emerald-950 via-emerald-900 to-[#5c1212] p-6 text-center text-emerald-100 ${className}`}
      >
        <Building2 className="h-7 w-7 text-emerald-300/80" aria-hidden="true" />
        {!decorative && (
          <p className="text-xs font-medium text-emerald-100/90">
            {fallbackLabel}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className={`overflow-hidden ${className}`}>
      <img
        src={src}
        alt={decorative ? '' : alt}
        aria-hidden={decorative || undefined}
        referrerPolicy="no-referrer"
        loading={priority ? 'eager' : 'lazy'}
        draggable={false}
        onError={() => setFailed(true)}
        className={imgClassName}
      />
    </div>
  );
}
