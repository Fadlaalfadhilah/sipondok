import { useState } from 'react';

export const SIPONDOK_LOGO_SRC = '/assets/aistudio/logo_web_2a081690.jpeg';

export type SipondokLogoSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface SipondokLogoProps {
  size?: SipondokLogoSize;
  className?: string;
  decorative?: boolean;
}

const SIZE_CLASSES: Record<SipondokLogoSize, string> = {
  xs: 'h-7 w-7 rounded-lg p-0.5',
  sm: 'h-9 w-9 rounded-xl p-1',
  md: 'h-11 w-11 rounded-xl p-1',
  lg: 'h-14 w-14 rounded-2xl p-1.5',
  xl: 'h-24 w-24 sm:h-28 sm:w-28 rounded-2xl p-2',
};

export function SipondokLogo({
  size = 'sm',
  className = '',
  decorative = false,
}: SipondokLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      className={`inline-flex aspect-square shrink-0 items-center justify-center overflow-hidden bg-[#FFFDF8] ring-1 ring-[#C6A66B]/60 shadow-xs dark:ring-[#C6A66B]/55 ${SIZE_CLASSES[size]} ${className}`}
    >
      {imgFailed ? (
        <span className="font-bold text-xs tracking-tight text-[#123D32] select-none">
          UQ
        </span>
      ) : (
        <img
          src={SIPONDOK_LOGO_SRC}
          alt={
            decorative
              ? ''
              : "Logo Resmi Pondok Pesantren Ulumul Qur'an Putra"
          }
          aria-hidden={decorative || undefined}
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-contain select-none"
        />
      )}
    </div>
  );
}
