import { useEffect, useState } from 'react';
import { UserRound } from 'lucide-react';
import type { PortraitAdjustments } from '../types/ndcac';
import { isSafeMediaUrl } from '../lib/urlSafety';
import {
  getPortraitAspectClass,
  getPortraitMediaStyle,
  normalizePortraitSettings,
} from '../lib/portraitStyle';

interface PortraitVisualProps {
  src: string;
  alt: string;
  settings?: Partial<PortraitAdjustments> | null;
  className?: string;
  onNaturalSize?: (dims: { width: number; height: number } | null) => void;
  showCropGrid?: boolean;
}

export function PortraitVisual({
  src,
  alt,
  settings,
  className = '',
  onNaturalSize,
  showCropGrid = false,
}: PortraitVisualProps) {
  const safeUrl = isSafeMediaUrl(src);
  const [failed, setFailed] = useState(false);
  const norm = normalizePortraitSettings(settings);
  const aspectClass = getPortraitAspectClass(norm.aspect);
  const isContain = norm.fitMode === 'contain';

  useEffect(() => {
    setFailed(false);
    if (!safeUrl) onNaturalSize?.(null);
  }, [safeUrl, onNaturalSize]);

  return (
    <div
      className={`relative w-full overflow-hidden rounded-2xl border border-[#295E49]/75 bg-[#06120D] shadow-xl shadow-black/40 ${aspectClass} ${className}`}
    >
      {!safeUrl || failed ? (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#0F291F] via-[#133427] to-[#081711] p-6 text-center text-[#8CA89A]">
          <UserRound className="h-10 w-10 text-[#F97316]/75" strokeWidth={1.6} />
          <span className="max-w-[200px] text-xs font-medium text-[#C8DAD0]/80">{alt}</span>
        </div>
      ) : (
        <>
          {/* Soft ambient blurred fill behind Full Photo mode so no harsh black bars appear */}
          {isContain && (
            <img
              src={safeUrl}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-30 blur-2xl"
            />
          )}
          <img
            src={safeUrl}
            alt={alt}
            referrerPolicy="no-referrer"
            draggable={false}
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
            style={getPortraitMediaStyle(norm)}
            className="relative z-[1] h-full w-full select-none transition-[transform,object-position] duration-100 ease-out will-change-transform"
          />
        </>
      )}

      {/* Subtle inner glass border */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[3] rounded-2xl ring-1 ring-inset ring-white/10"
      />

      {/* Rule-of-thirds crop guide overlay shown while adjusting in Admin Panel */}
      {showCropGrid && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[4]">
          <div className="absolute inset-y-0 left-1/3 w-px bg-white/30" />
          <div className="absolute inset-y-0 left-2/3 w-px bg-white/30" />
          <div className="absolute inset-x-0 top-1/3 h-px bg-white/30" />
          <div className="absolute inset-x-0 top-2/3 h-px bg-white/30" />
        </div>
      )}
    </div>
  );
}
