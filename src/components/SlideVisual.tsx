import { useEffect, useState } from 'react';
import { Mountain } from 'lucide-react';
import type { HeroSlide } from '../types/ndcac';
import { isSafeMediaUrl } from '../lib/urlSafety';
import { getSlideMediaStyle, getSlideOverlayStyle } from '../lib/slideStyle';

interface SlideVisualProps {
  slide: HeroSlide;
  alt?: string;
  loading?: 'eager' | 'lazy';
  strongerOverlay?: boolean;
  onNaturalSize?: (dims: { width: number; height: number } | null) => void;
}

export function SlideVisual({
  slide,
  alt,
  loading = 'eager',
  strongerOverlay = false,
  onNaturalSize,
}: SlideVisualProps) {
  const safeUrl = isSafeMediaUrl(slide.imageUrl);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (!safeUrl) onNaturalSize?.(null);
  }, [safeUrl, onNaturalSize]);

  if (!safeUrl || failed) {
    return (
      <div className="relative flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#0F291F] via-[#133427] to-[#081711] p-4 text-center text-[#8CA89A]">
        <Mountain className="h-8 w-8 text-[#F97316]/80" strokeWidth={1.6} />
        <span className="max-w-[220px] text-xs font-medium text-[#C8DAD0]/80">
          {alt || slide.caption || 'Slide preview'}
        </span>
      </div>
    );
  }

  const isContain = slide.fitMode === 'contain';

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#06120D]">
      {/* Subtle blurred ambient fill strictly behind contain-mode images */}
      {isContain && (
        <img
          src={safeUrl}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full scale-110 object-cover opacity-35 blur-2xl"
        />
      )}
      <img
        src={safeUrl}
        alt={alt || slide.caption || 'OBAC expedition slide'}
        loading={loading}
        referrerPolicy="no-referrer"
        onError={() => {
          setFailed(true);
          onNaturalSize?.(null);
        }}
        onLoad={(e) => {
          const img = e.currentTarget;
          if (img.naturalWidth && img.naturalHeight) {
            onNaturalSize?.({ width: img.naturalWidth, height: img.naturalHeight });
          }
        }}
        style={getSlideMediaStyle(slide)}
        className="relative z-[1] h-full w-full transition-[transform,filter,object-position] duration-150 ease-out will-change-transform"
      />
      <div
        aria-hidden="true"
        style={getSlideOverlayStyle(slide, strongerOverlay)}
        className="pointer-events-none absolute inset-0 z-[2] transition-[background] duration-150"
      />
    </div>
  );
}
