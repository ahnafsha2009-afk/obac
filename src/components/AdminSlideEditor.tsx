import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowDown,
  ArrowUp,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import type { HeroLayoutMode, HeroSlide } from '../types/ndcac';
import { DEFAULT_SLIDE_ADJUSTMENTS, normalizeSlide } from '../lib/slideStyle';
import { FieldInput, ImageField } from './AdminInputs';
import { SlideVisual } from './SlideVisual';

interface AdminSlideEditorProps {
  slides: HeroSlide[];
  fallbackHeroImage: string;
  heroLayout: HeroLayoutMode;
  onHeroLayoutChange: (mode: HeroLayoutMode) => void;
  onChange: (slides: HeroSlide[]) => void;
  sessionToken: string;
  onError: (msg: string) => void;
}

function RangeSlider({
  label,
  valueText,
  min,
  max,
  step,
  value,
  onChange,
}: {
  label: string;
  valueText: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-[#C8DAD0]">{label}</span>
        <span className="font-mono text-[11px] text-[#FB923C] tabular-nums">{valueText}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-[#1C4736] accent-[#F97316]"
      />
    </label>
  );
}

export function AdminSlideEditor({
  slides,
  fallbackHeroImage,
  heroLayout,
  onHeroLayoutChange,
  onChange,
  sessionToken,
  onError,
}: AdminSlideEditorProps) {
  const [expandedId, setExpandedId] = useState<string | null>(slides[0]?.id ?? null);
  const [dimsMap, setDimsMap] = useState<Record<string, { width: number; height: number } | null>>({});

  const updateSlide = (id: string, patch: Partial<HeroSlide>) => {
    onChange(slides.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const resetAdjustments = (id: string) => {
    updateSlide(id, { ...DEFAULT_SLIDE_ADJUSTMENTS });
  };

  return (
    <div className="space-y-5 rounded-2xl border border-[#1C4736] bg-[#081711]/75 p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-base font-bold text-[#F2F7F4]">
            Home Hero Slideshow & Image Adjustment
          </h2>
          <p className="text-xs text-[#A5BEB1]">
            Choose Framed Card or Full-Screen style, reorder slides, set timing, and fine-tune every photo live.
          </p>
        </div>

        <button
          type="button"
          disabled={slides.length >= 12}
          onClick={() => {
            const newSlide: HeroSlide = {
              id: `slide-${Date.now().toString(36)}`,
              imageUrl: fallbackHeroImage,
              caption: '',
              durationSeconds: 5,
              ...DEFAULT_SLIDE_ADJUSTMENTS,
            };
            onChange([...slides, newSlide]);
            setExpandedId(newSlide.id);
          }}
          className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#F97316] px-4 text-xs font-semibold text-[#06120D] hover:bg-[#FB923C] disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add Slide</span>
        </button>
      </div>

      {/* Hero Display Layout Toggle */}
      <div className="flex flex-col gap-2 rounded-xl border border-[#1C4736] bg-[#0B1F17] p-3 sm:flex-row sm:items-center sm:justify-between">
        <span className="text-xs font-medium text-[#C8DAD0]">Hero Layout Style</span>
        <div className="inline-flex rounded-lg border border-[#1C4736] bg-[#081711] p-1">
          {(
            [
              { id: 'framed', label: 'Framed Card (Sharper)' },
              { id: 'full', label: 'Full-Screen Banner' },
            ] as const
          ).map((opt) => {
            const active = heroLayout === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onHeroLayoutChange(opt.id)}
                className={`min-h-[34px] rounded-md px-3 text-xs font-semibold transition-colors ${
                  active ? 'bg-[#F97316] text-[#06120D]' : 'text-[#A5BEB1] hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {slides.length === 0 ? (
        <p className="text-xs text-[#8CA89A]">
          No slideshow images yet. Click Add Slide to get started.
        </p>
      ) : (
        <div className="space-y-4">
          {slides.map((rawSlide, idx) => {
            const slide = normalizeSlide(rawSlide);
            const isOpen = expandedId === slide.id;
            const dims = dimsMap[slide.id];
            const isLowRes = dims && (dims.width < 600 || dims.height < 400);

            return (
              <div
                key={slide.id}
                className="overflow-hidden rounded-2xl border border-[#1C4736] bg-[#0B1F17]"
              >
                {/* Header Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 p-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-[#295E49]">
                      <SlideVisual slide={slide} />
                    </div>
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-semibold text-[#FB923C] tabular-nums">
                        Slide #{idx + 1} · {slide.durationSeconds}s
                      </p>
                      <p className="truncate text-xs text-[#C8DAD0]">
                        {slide.caption || 'Untitled slide'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : slide.id)}
                      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                        isOpen
                          ? 'border-[#F97316] bg-[#F97316]/15 text-[#FB923C]'
                          : 'border-[#295E49] text-[#C8DAD0] hover:border-[#F97316] hover:text-white'
                      }`}
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      <span>{isOpen ? 'Hide Controls' : 'Adjust Photo'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => {
                        const next = [...slides];
                        [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                        onChange(next);
                      }}
                      className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-[#295E49] text-[#C8DAD0] hover:border-[#F97316] hover:text-white disabled:opacity-35"
                      aria-label="Move slide up"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === slides.length - 1}
                      onClick={() => {
                        const next = [...slides];
                        [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                        onChange(next);
                      }}
                      className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-[#295E49] text-[#C8DAD0] hover:border-[#F97316] hover:text-white disabled:opacity-35"
                      aria-label="Move slide down"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onChange(slides.filter((s) => s.id !== slide.id))}
                      className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-red-900/60 text-red-300 hover:bg-red-950/60"
                      aria-label="Delete slide"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Expandable Live Preview & Adjustment Studio */}
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.24 }}
                      className="overflow-hidden border-t border-[#1C4736]"
                    >
                      <div className="space-y-5 p-4 sm:p-5">
                        <ImageField
                          label="Slide Image"
                          value={slide.imageUrl}
                          onChange={(url) => updateSlide(slide.id, { imageUrl: url })}
                          sessionToken={sessionToken}
                          onError={onError}
                        />

                        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                          {/* Live Preview */}
                          <div className="space-y-2.5 lg:col-span-5">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-[#F2F7F4]">Live Preview</span>
                              {dims && (
                                <span
                                  className={`font-mono text-[11px] tabular-nums ${
                                    isLowRes ? 'text-amber-300' : 'text-[#8CA89A]'
                                  }`}
                                >
                                  {dims.width} × {dims.height} px
                                </span>
                              )}
                            </div>
                            <div
                              className={`relative w-full overflow-hidden rounded-2xl border border-[#295E49] bg-[#06120D] shadow-lg ${
                                heroLayout === 'full' ? 'aspect-[16/10]' : 'aspect-square max-w-[300px]'
                              }`}
                            >
                              <SlideVisual
                                slide={slide}
                                strongerOverlay={heroLayout === 'full'}
                                onNaturalSize={(d) =>
                                  setDimsMap((prev) => {
                                    const cur = prev[slide.id];
                                    if (cur?.width === d?.width && cur?.height === d?.height) return prev;
                                    return { ...prev, [slide.id]: d };
                                  })
                                }
                              />
                              {slide.caption && (
                                <p className="pointer-events-none absolute inset-x-0 bottom-0 z-10 px-4 pb-3 font-display text-xs font-semibold text-[#F2F7F4] drop-shadow">
                                  {slide.caption}
                                </p>
                              )}
                            </div>
                            {isLowRes && (
                              <div className="flex items-start gap-2 rounded-lg border border-amber-500/35 bg-amber-950/35 p-2.5 text-[11px] leading-relaxed text-amber-200">
                                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                                <span>
                                  This file is small ({dims.width}×{dims.height} px). Framed Card mode keeps it sharper—upload a higher-res original for full-screen clarity.
                                </span>
                              </div>
                            )}
                          </div>

                          {/* Adjustment Sliders */}
                          <div className="space-y-4 lg:col-span-7">
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                              <div className="sm:col-span-2">
                                <FieldInput
                                  label="Optional Caption"
                                  value={slide.caption || ''}
                                  onChange={(val) => updateSlide(slide.id, { caption: val })}
                                  placeholder="e.g. OBAC Trip to Bandarban"
                                />
                              </div>
                              <div className="space-y-1.5">
                                <label className="block text-xs font-medium text-[#C8DAD0]">
                                  Duration (sec)
                                </label>
                                <input
                                  type="number"
                                  min={1}
                                  max={60}
                                  value={slide.durationSeconds}
                                  onChange={(e) =>
                                    updateSlide(slide.id, {
                                      durationSeconds: Math.max(
                                        1,
                                        Math.min(60, Number(e.target.value) || 5)
                                      ),
                                    })
                                  }
                                  className="min-h-[44px] w-full rounded-xl border border-[#1C4736] bg-[#081711] px-3.5 text-sm text-[#F2F7F4] tabular-nums focus:border-[#F97316] focus:outline-none"
                                />
                              </div>
                            </div>

                            {/* Fit Mode + Reset */}
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-medium text-[#C8DAD0]">Fit Mode:</span>
                                <div className="inline-flex rounded-lg border border-[#1C4736] bg-[#081711] p-0.5">
                                  {(['cover', 'contain'] as const).map((m) => (
                                    <button
                                      key={m}
                                      type="button"
                                      onClick={() => updateSlide(slide.id, { fitMode: m })}
                                      className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                                        slide.fitMode === m
                                          ? 'bg-[#F97316] text-[#06120D]'
                                          : 'text-[#A5BEB1] hover:text-white'
                                      }`}
                                    >
                                      {m}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => resetAdjustments(slide.id)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[#295E49] px-3 py-1.5 text-xs font-medium text-[#C8DAD0] hover:border-[#F97316] hover:text-white"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                <span>Reset Adjustments</span>
                              </button>
                            </div>

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                              <RangeSlider
                                label="Crop Left / Right"
                                valueText={`${slide.posX}%`}
                                min={0}
                                max={100}
                                step={1}
                                value={slide.posX}
                                onChange={(v) => updateSlide(slide.id, { posX: v })}
                              />
                              <RangeSlider
                                label="Crop Up / Down"
                                valueText={`${slide.posY}%`}
                                min={0}
                                max={100}
                                step={1}
                                value={slide.posY}
                                onChange={(v) => updateSlide(slide.id, { posY: v })}
                              />
                              <RangeSlider
                                label="Zoom Scale"
                                valueText={`${slide.zoom.toFixed(2)}×`}
                                min={1}
                                max={2.5}
                                step={0.05}
                                value={slide.zoom}
                                onChange={(v) => updateSlide(slide.id, { zoom: v })}
                              />
                              <RangeSlider
                                label="Dark Overlay"
                                valueText={`${slide.overlayOpacity}%`}
                                min={0}
                                max={90}
                                step={1}
                                value={slide.overlayOpacity}
                                onChange={(v) => updateSlide(slide.id, { overlayOpacity: v })}
                              />
                              <RangeSlider
                                label="Brightness"
                                valueText={`${slide.brightness}%`}
                                min={50}
                                max={150}
                                step={1}
                                value={slide.brightness}
                                onChange={(v) => updateSlide(slide.id, { brightness: v })}
                              />
                              <RangeSlider
                                label="Contrast"
                                valueText={`${slide.contrast}%`}
                                min={50}
                                max={150}
                                step={1}
                                value={slide.contrast}
                                onChange={(v) => updateSlide(slide.id, { contrast: v })}
                              />
                              <div className="sm:col-span-2">
                                <RangeSlider
                                  label="Blur"
                                  valueText={`${slide.blur.toFixed(1)} px`}
                                  min={0}
                                  max={12}
                                  step={0.5}
                                  value={slide.blur}
                                  onChange={(v) => updateSlide(slide.id, { blur: v })}
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
