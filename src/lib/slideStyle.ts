import type { CSSProperties } from 'react';
import type { HeroSlide, SlideFitMode } from '../types/ndcac';

export const DEFAULT_SLIDE_ADJUSTMENTS = {
  posX: 50,
  posY: 32,
  zoom: 1,
  fitMode: 'cover' as SlideFitMode,
  overlayOpacity: 28,
  brightness: 100,
  contrast: 100,
  blur: 0,
};

function clampNum(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

export function normalizeSlide(slide: HeroSlide) {
  const fitMode: SlideFitMode = slide.fitMode === 'contain' ? 'contain' : 'cover';
  return {
    ...slide,
    durationSeconds: Math.round(clampNum(slide.durationSeconds, 1, 60, 5)),
    posX: Math.round(clampNum(slide.posX, 0, 100, DEFAULT_SLIDE_ADJUSTMENTS.posX)),
    posY: Math.round(clampNum(slide.posY, 0, 100, DEFAULT_SLIDE_ADJUSTMENTS.posY)),
    zoom: Number(clampNum(slide.zoom, 1, 2.5, DEFAULT_SLIDE_ADJUSTMENTS.zoom).toFixed(2)),
    fitMode,
    overlayOpacity: Math.round(
      clampNum(slide.overlayOpacity, 0, 90, DEFAULT_SLIDE_ADJUSTMENTS.overlayOpacity)
    ),
    brightness: Math.round(
      clampNum(slide.brightness, 50, 150, DEFAULT_SLIDE_ADJUSTMENTS.brightness)
    ),
    contrast: Math.round(
      clampNum(slide.contrast, 50, 150, DEFAULT_SLIDE_ADJUSTMENTS.contrast)
    ),
    blur: Number(clampNum(slide.blur, 0, 12, DEFAULT_SLIDE_ADJUSTMENTS.blur).toFixed(1)),
  };
}

export function getSlideMediaStyle(slide: HeroSlide): CSSProperties {
  const s = normalizeSlide(slide);
  return {
    objectFit: s.fitMode,
    objectPosition: `${s.posX}% ${s.posY}%`,
    transform: `scale(${s.zoom})`,
    transformOrigin: `${s.posX}% ${s.posY}%`,
    filter: `brightness(${s.brightness}%) contrast(${s.contrast}%) blur(${s.blur}px)`,
  };
}

export function getSlideOverlayStyle(slide: HeroSlide, strongerForFull = false): CSSProperties {
  const s = normalizeSlide(slide);
  const alpha = s.overlayOpacity / 100;
  if (strongerForFull) {
    const base = Math.max(0.25, alpha);
    return {
      background: `linear-gradient(to top, rgba(8,23,17,${Math.min(0.95, base + 0.48)}) 0%, rgba(8,23,17,${Math.min(0.88, base + 0.22)}) 45%, rgba(6,18,13,${Math.min(0.75, base)}) 100%)`,
    };
  }
  return {
    background: `linear-gradient(to top, rgba(6,18,13,${Math.min(0.95, alpha + 0.28)}) 0%, rgba(6,18,13,${alpha}) 55%, rgba(6,18,13,${alpha * 0.45}) 100%)`,
  };
}
