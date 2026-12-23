import React, { useState, useEffect } from 'react';
import { Mountain } from 'lucide-react';
import { isSafeMediaUrl } from '../lib/urlSafety';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  loading?: 'lazy' | 'eager';
  objectPosition?: string;
}

export function SafeImage({
  src,
  alt,
  className = 'h-full w-full object-cover',
  loading = 'lazy',
  objectPosition = 'object-center',
}: SafeImageProps) {
  const safeUrl = isSafeMediaUrl(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [safeUrl]);

  if (!safeUrl || failed) {
    return (
      <div
        className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#0F291F] via-[#133427] to-[#081711] p-4 text-center text-[#8CA89A]"
        role="img"
        aria-label={alt}
      >
        <Mountain className="h-7 w-7 text-[#F97316]/80" strokeWidth={1.6} />
        <span className="max-w-[200px] text-xs font-medium text-[#C8DAD0]/80 line-clamp-2">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={safeUrl}
      alt={alt}
      loading={loading}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} ${objectPosition}`}
    />
  );
}
