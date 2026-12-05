import { useEffect, useState } from 'react';
import {
  getAvatarInitials,
  getDeterministicAvatarTone,
} from '../../services/profileStorage';

export type UserAvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface UserAvatarProps {
  name: string;
  src?: string | null;
  seed?: string | number;
  size?: UserAvatarSize;
  alt?: string;
  className?: string;
}

const SIZE_CLASSES: Record<UserAvatarSize, string> = {
  xs: 'h-6 w-6 text-[11px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-16 w-16 text-lg',
  xl: 'h-24 w-24 text-2xl',
};

export function UserAvatar({
  name,
  src,
  seed,
  size = 'md',
  alt,
  className = '',
}: UserAvatarProps) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [src]);

  const sizeClass = SIZE_CLASSES[size];
  const toneClass = getDeterministicAvatarTone(seed ?? name);
  const initials = getAvatarInitials(name);
  const showImage = Boolean(src && src.trim().length > 0 && !imgError);

  if (showImage) {
    return (
      <div
        className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#C6A66B]/65 bg-[#F2ECE0] dark:border-[#C6A66B]/55 dark:bg-[#0B261F] ${sizeClass} ${className}`}
      >
        <img
          src={src!}
          alt={alt ?? `Foto profil ${name}`}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      aria-label={alt ?? `Avatar ${name}`}
      className={`inline-flex shrink-0 select-none items-center justify-center rounded-full border border-[#C6A66B]/55 font-bold tracking-tight shadow-xs ${sizeClass} ${toneClass} ${className}`}
    >
      <span>{initials}</span>
    </div>
  );
}
