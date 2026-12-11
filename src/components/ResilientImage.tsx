import { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { sanitizeSafeMediaUrl } from '../utils/safeUrl';

interface ResilientImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export function ResilientImage({
  src,
  alt,
  className = '',
  fallbackLabel = 'ATENNTO · Cisneros',
}: ResilientImageProps) {
  const normalizedSrc = sanitizeSafeMediaUrl(src);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [normalizedSrc]);

  if (!normalizedSrc || hasError) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#1D3557] via-[#1B4332] to-[#6B1724] text-white p-6 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <ImageOff className="w-7 h-7 opacity-80 mb-2" aria-hidden="true" />
        <span className="font-display text-sm font-semibold tracking-tight">
          {fallbackLabel}
        </span>
      </div>
    );
  }

  return (
    <img
      src={normalizedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={className}
    />
  );
}
