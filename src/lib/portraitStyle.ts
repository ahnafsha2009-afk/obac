import type { CSSProperties } from 'react';
import type { PortraitAdjustments, PortraitAspect, PortraitFitMode } from '../types/ndcac';

export const DEFAULT_PORTRAIT_SETTINGS: PortraitAdjustments = {
  fitMode: 'contain',
  aspect: '4/5',
  posX: 50,
  posY: 20,
  zoom: 1,
};

export const PORTRAIT_ASPECT_OPTIONS: Array<{
  id: PortraitAspect;
  label: string;
  className: string;
}> = [
  { id: '4/5', label: 'Portrait (4:5)', className: 'aspect-[4/5]' },
  { id: '3/4', label: 'Classic (3:4)', className: 'aspect-[3/4]' },
  { id: '1/1', label: 'Square (1:1)', className: 'aspect-square' },
  { id: '4/3', label: 'Landscape (4:3)', className: 'aspect-[4/3]' },
];

const VALID_ASPECTS = new Set<PortraitAspect>(['4/5', '3/4', '1/1', '4/3']);

function clampNum(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

export function normalizePortraitSettings(
  input?: Partial<PortraitAdjustments> | null
): PortraitAdjustments {
  const fitMode: PortraitFitMode = input?.fitMode === 'cover' ? 'cover' : 'contain';
  const aspect: PortraitAspect =
    input?.aspect && VALID_ASPECTS.has(input.aspect)
      ? input.aspect
      : DEFAULT_PORTRAIT_SETTINGS.aspect;
  return {
    fitMode,
    aspect,
    posX: Math.round(clampNum(input?.posX, 0, 100, DEFAULT_PORTRAIT_SETTINGS.posX)),
    posY: Math.round(clampNum(input?.posY, 0, 100, DEFAULT_PORTRAIT_SETTINGS.posY)),
    zoom: Number(clampNum(input?.zoom, 1, 3, DEFAULT_PORTRAIT_SETTINGS.zoom).toFixed(2)),
  };
}

export function getPortraitAspectClass(aspect?: PortraitAspect): string {
  const found = PORTRAIT_ASPECT_OPTIONS.find((o) => o.id === aspect);
  return found ? found.className : 'aspect-[4/5]';
}

export function getPortraitMediaStyle(settings?: Partial<PortraitAdjustments> | null): CSSProperties {
  const s = normalizePortraitSettings(settings);
  return {
    objectFit: s.fitMode,
    objectPosition: `${s.posX}% ${s.posY}%`,
    transform: `scale(${s.zoom})`,
    transformOrigin: `${s.posX}% ${s.posY}%`,
  };
}
