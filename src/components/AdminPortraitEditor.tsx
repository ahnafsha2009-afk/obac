import React, { useRef, useState } from 'react';
import { Crop, Maximize2, Move, RotateCcw } from 'lucide-react';
import type { PortraitAdjustments, PortraitAspect, PortraitFitMode } from '../types/ndcac';
import {
  DEFAULT_PORTRAIT_SETTINGS,
  PORTRAIT_ASPECT_OPTIONS,
  normalizePortraitSettings,
} from '../lib/portraitStyle';
import { ImageField } from './AdminInputs';
import { PortraitVisual } from './PortraitVisual';

interface AdminPortraitEditorProps {
  label: string;
  imageUrl: string;
  settings?: Partial<PortraitAdjustments> | null;
  onImageUrlChange: (url: string) => void;
  onSettingsChange: (next: PortraitAdjustments) => void;
  sessionToken: string;
  onError: (msg: string) => void;
}

export function AdminPortraitEditor({
  label,
  imageUrl,
  settings,
  onImageUrlChange,
  onSettingsChange,
  sessionToken,
  onError,
}: AdminPortraitEditorProps) {
  const norm = normalizePortraitSettings(settings);
  const [dims, setDims] = useState<{ width: number; height: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef<{
    clientX: number;
    clientY: number;
    startPosX: number;
    startPosY: number;
    width: number;
    height: number;
  } | null>(null);

  const update = (patch: Partial<PortraitAdjustments>) => {
    onSettingsChange(normalizePortraitSettings({ ...norm, ...patch }));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!imageUrl) return;
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      startPosX: norm.posX,
      startPosY: norm.posY,
      width: rect.width || 1,
      height: rect.height || 1,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = dragStartRef.current;
    if (!start) return;
    // Drag direction moves the visible image naturally
    const dxPct = ((e.clientX - start.clientX) / start.width) * 100;
    const dyPct = ((e.clientY - start.clientY) / start.height) * 100;
    const sensitivity = Math.max(0.55, 1.15 / Math.sqrt(norm.zoom));
    update({
      posX: Math.round(start.startPosX - dxPct * sensitivity),
      posY: Math.round(start.startPosY - dyPct * sensitivity),
    });
  };

  const handlePointerUp = () => {
    dragStartRef.current = null;
    setDragging(false);
  };

  return (
    <div className="space-y-4 rounded-2xl border border-[#1C4736] bg-[#081711]/75 p-4 sm:p-5">
      <ImageField
        label={label}
        value={imageUrl}
        onChange={onImageUrlChange}
        sessionToken={sessionToken}
        onError={onError}
      />

      <div className="grid grid-cols-1 gap-6 pt-2 lg:grid-cols-12 lg:items-start">
        {/* Interactive Live Portrait Preview */}
        <div className="space-y-2.5 lg:col-span-5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#F2F7F4]">Live Administration Preview</span>
            {dims && (
              <span className="font-mono text-[11px] text-[#8CA89A] tabular-nums">
                {dims.width} × {dims.height} px
              </span>
            )}
          </div>

          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={`mx-auto w-full max-w-[280px] touch-none select-none rounded-2xl ${
              dragging ? 'cursor-grabbing ring-2 ring-[#F97316]' : 'cursor-grab'
            }`}
            title="Drag directly on the photo to adjust crop position"
          >
            <PortraitVisual
              src={imageUrl}
              alt={label}
              settings={norm}
              onNaturalSize={(d) => {
                if (d?.width !== dims?.width || d?.height !== dims?.height) {
                  setDims(d);
                }
              }}
              showCropGrid={dragging || norm.fitMode === 'cover'}
            />
          </div>

          <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-[#8CA89A]">
            <Move className="h-3 w-3 text-[#FB923C]" />
            <span>
              {norm.fitMode === 'contain'
                ? 'Full photo visible — switch to Crop & Fill to trim edges'
                : 'Drag photo directly or use sliders to frame exactly'}
            </span>
          </p>
        </div>

        {/* Framing & Crop Controls */}
        <div className="space-y-4 lg:col-span-7">
          {/* Display Mode */}
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[#C8DAD0]">Display Mode</span>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'contain', label: 'Full Photo (No Crop)', icon: Maximize2 },
                  { id: 'cover', label: 'Crop & Fill Frame', icon: Crop },
                ] as Array<{ id: PortraitFitMode; label: string; icon: typeof Crop }>
              ).map(({ id, label: optLabel, icon: Icon }) => {
                const active = norm.fitMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => update({ fitMode: id })}
                    className={`flex min-h-[42px] items-center justify-center gap-2 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-[#F97316] bg-[#F97316] text-[#06120D]'
                        : 'border-[#1C4736] bg-[#0B1F17] text-[#C8DAD0] hover:border-[#F97316]/60 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{optLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Standard Frame Format */}
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[#C8DAD0]">Frame Format</span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {PORTRAIT_ASPECT_OPTIONS.map((opt) => {
                const active = norm.aspect === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => update({ aspect: opt.id as PortraitAspect })}
                    className={`min-h-[38px] rounded-lg border px-2 text-xs font-medium transition-colors ${
                      active
                        ? 'border-[#FB923C] bg-[#F97316]/20 text-[#FDBA74]'
                        : 'border-[#1C4736] bg-[#0B1F17] text-[#A5BEB1] hover:border-[#295E49] hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Zoom & Position Sliders */}
          <div className="space-y-3 rounded-xl border border-[#1C4736]/80 bg-[#0B1F17]/70 p-3.5">
            <label className="block space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#C8DAD0]">Zoom (Crop Tighter)</span>
                <span className="font-mono text-[11px] text-[#FB923C] tabular-nums">
                  {norm.zoom.toFixed(2)}×
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={3}
                step={0.05}
                value={norm.zoom}
                onChange={(e) => update({ zoom: Number(e.target.value) })}
                className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-[#1C4736] accent-[#F97316]"
              />
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#C8DAD0]">Left / Right</span>
                  <span className="font-mono text-[11px] text-[#FB923C] tabular-nums">
                    {norm.posX}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={norm.posX}
                  onChange={(e) => update({ posX: Number(e.target.value) })}
                  className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-[#1C4736] accent-[#F97316]"
                />
              </label>

              <label className="block space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#C8DAD0]">Up / Down</span>
                  <span className="font-mono text-[11px] text-[#FB923C] tabular-nums">
                    {norm.posY}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={norm.posY}
                  onChange={(e) => update({ posY: Number(e.target.value) })}
                  className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-[#1C4736] accent-[#F97316]"
                />
              </label>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => onSettingsChange({ ...DEFAULT_PORTRAIT_SETTINGS })}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#295E49] px-3 text-xs font-medium text-[#C8DAD0] transition-colors hover:border-[#F97316] hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Portrait Framing</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
