import React, { useRef, useState } from 'react';
import {
  Stamp,
  RotateCcw,
  Upload,
  Sparkles,
  Grid3X3,
  Type,
  BadgeCheck,
  Image as ImageIcon,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  DEFAULT_WATERMARK_CONFIG,
  WATERMARK_FONTS,
  WATERMARK_PRESETS,
} from '../types/upscaler';
import type {
  WatermarkConfig,
  WatermarkFontFamily,
  WatermarkPosition,
  WatermarkStyleMode,
} from '../types/upscaler';

interface WatermarkPanelProps {
  watermark: WatermarkConfig;
  onChange: (updater: (prev: WatermarkConfig) => WatermarkConfig) => void;
  onReset: () => void;
}

const POSITION_GRID: { id: WatermarkPosition; label: string }[] = [
  { id: 'top-left', label: 'Top Left' },
  { id: 'top-center', label: 'Top Center' },
  { id: 'top-right', label: 'Top Right' },
  { id: 'mid-left', label: 'Mid Left' },
  { id: 'center', label: 'Center' },
  { id: 'mid-right', label: 'Mid Right' },
  { id: 'bottom-left', label: 'Bottom Left' },
  { id: 'bottom-center', label: 'Bottom Center' },
  { id: 'bottom-right', label: 'Bottom Right' },
];

const COLOR_SWATCHES = ['#FFFFFF', '#0F172A', '#F59E0B', '#2DD4BF', '#FB7185', '#A78BFA'];

function sliderFill(value: number, min: number, max: number): string {
  const pct = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
  return `linear-gradient(to right, #2DD4BF 0%, #14B8A6 ${pct}%, #1A2436 ${pct}%, #1A2436 100%)`;
}

export const WatermarkPanel: React.FC<WatermarkPanelProps> = ({ watermark, onChange, onReset }) => {
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const updateField = <K extends keyof WatermarkConfig>(key: K, value: WatermarkConfig[K]) => {
    onChange((prev) => ({
      ...prev,
      enabled: key === 'enabled' ? (value as boolean) : true,
      [key]: value,
    }));
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Encode as DataURL so custom logo survives offline reloads
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChange((prev) => ({
          ...prev,
          enabled: true,
          styleMode: 'logo',
          logoUrl: reader.result as string,
          logoName: file.name,
        }));
      }
    };
    reader.onerror = () => {
      const objectUrl = URL.createObjectURL(file);
      onChange((prev) => ({
        ...prev,
        enabled: true,
        styleMode: 'logo',
        logoUrl: objectUrl,
        logoName: file.name,
      }));
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const modeButtons: { id: WatermarkStyleMode; label: string; icon: React.ReactNode }[] = [
    { id: 'text', label: 'Text', icon: <Type className="w-3.5 h-3.5" /> },
    { id: 'badge', label: 'Badge', icon: <BadgeCheck className="w-3.5 h-3.5" /> },
    { id: 'tiled', label: 'Tiled', icon: <Grid3X3 className="w-3.5 h-3.5" /> },
    { id: 'logo', label: 'Logo', icon: <ImageIcon className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="space-y-4 select-none pb-4">
      {/* Top Enable Switch & Reset */}
      <div className="flex items-center justify-between bg-[#0B0F17] p-3 rounded-xl border border-white/[0.08]">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center border transition-colors ${
              watermark.enabled
                ? 'bg-teal-400/15 border-teal-400/40 text-teal-300'
                : 'bg-[#141C2B] border-white/[0.08] text-slate-400'
            }`}
          >
            <Stamp className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs font-semibold text-white">Watermark</p>
            <p className="text-[10px] text-slate-400">
              {watermark.enabled ? 'Visible on 4K preview & export' : 'Currently disabled'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {watermark.enabled && (
            <button
              type="button"
              onClick={onReset}
              title="Reset watermark settings"
              className="p-2 min-w-[34px] min-h-[34px] rounded-lg bg-[#141C2B] hover:bg-[#1B263B] border border-white/[0.08] text-slate-400 hover:text-white transition-colors cursor-pointer flex items-center justify-center"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => updateField('enabled', !watermark.enabled)}
            className={`px-3.5 h-8 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
              watermark.enabled
                ? 'bg-teal-400 text-slate-950 shadow-sm shadow-teal-500/20'
                : 'bg-[#171E2C] text-slate-300 hover:text-white border border-white/[0.08]'
            }`}
          >
            {watermark.enabled ? 'Enabled' : 'Enable'}
          </button>
        </div>
      </div>

      {/* Quick Presets */}
      <div>
        <div className="flex items-center gap-1.5 mb-2">
          <Sparkles className="w-3 h-3 text-teal-400" />
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Quick Styles
          </span>
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1 studio-scroll">
          {WATERMARK_PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              onClick={() =>
                onChange((prev) => ({
                  ...prev,
                  ...preset.config,
                  enabled: true,
                }))
              }
              className="px-2.5 py-1.5 min-h-[32px] rounded-lg bg-[#0B0F17] hover:bg-[#141C2B] border border-white/[0.08] hover:border-teal-400/40 text-[11px] font-medium text-slate-200 whitespace-nowrap shrink-0 transition-all cursor-pointer"
            >
              {preset.name}
            </button>
          ))}
        </div>
      </div>

      {/* Style Mode Selector */}
      <div className="grid grid-cols-4 gap-1 bg-[#0B0F17] p-1 rounded-xl border border-white/[0.08]">
        {modeButtons.map((btn) => {
          const active = watermark.styleMode === btn.id;
          return (
            <button
              key={btn.id}
              type="button"
              onClick={() => updateField('styleMode', btn.id)}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-[11px] font-medium transition-all cursor-pointer ${
                active
                  ? 'bg-teal-400 text-slate-950 font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {btn.icon}
              <span>{btn.label}</span>
            </button>
          );
        })}
      </div>

      {/* Content / Text or Logo Upload */}
      {watermark.styleMode === 'logo' ? (
        <div className="bg-[#0B0F17] p-3 rounded-xl border border-white/[0.08] space-y-2.5">
          <input
            ref={logoInputRef}
            type="file"
            accept="image/png,image/svg+xml,image/webp,image/*"
            onChange={handleLogoUpload}
            className="hidden"
          />
          {watermark.logoUrl ? (
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={watermark.logoUrl}
                  alt="Custom watermark logo"
                  className="w-10 h-10 object-contain rounded-lg bg-black/40 p-1 border border-white/[0.1]"
                />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-white truncate">
                    {watermark.logoName || 'Uploaded Logo'}
                  </p>
                  <p className="text-[10px] text-slate-400">PNG / SVG transparent ready</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="px-2.5 h-8 rounded-lg bg-[#141C2B] hover:bg-[#1B263B] border border-white/[0.08] text-[11px] font-medium text-slate-200 cursor-pointer shrink-0"
              >
                Replace
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => logoInputRef.current?.click()}
              className="w-full py-4 rounded-lg border border-dashed border-white/[0.18] hover:border-teal-400/50 bg-[#0D131F] flex flex-col items-center gap-1.5 text-slate-300 hover:text-white transition-colors cursor-pointer"
            >
              <Upload className="w-4 h-4 text-teal-400" />
              <span className="text-xs font-medium">Upload Transparent Logo (PNG / SVG)</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5 bg-[#0B0F17] p-3 rounded-xl border border-white/[0.08]">
          <div>
            <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block mb-1">
              Watermark Text
            </label>
            <input
              type="text"
              value={watermark.text}
              onChange={(e) => updateField('text', e.target.value)}
              placeholder="@YourHandle or Studio Name"
              className="w-full bg-[#111724] border border-white/[0.1] focus:border-teal-400 rounded-lg px-2.5 py-2 text-xs text-white outline-none transition-colors"
            />
          </div>

          {(watermark.styleMode === 'text' || watermark.styleMode === 'badge') && (
            <div>
              <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block mb-1">
                Subtitle / Tagline (Optional)
              </label>
              <input
                type="text"
                value={watermark.subtext}
                onChange={(e) => updateField('subtext', e.target.value)}
                placeholder="Shot on Leica · 4K Master"
                className="w-full bg-[#111724] border border-white/[0.1] focus:border-teal-400 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 outline-none transition-colors"
              />
            </div>
          )}

          {/* Font Family & Typographic Toggles */}
          <div className="grid grid-cols-[1fr_auto] gap-2 pt-0.5">
            <select
              value={watermark.fontFamily}
              onChange={(e) => updateField('fontFamily', e.target.value as WatermarkFontFamily)}
              className="bg-[#111724] border border-white/[0.1] rounded-lg px-2.5 py-1.5 text-xs text-white outline-none cursor-pointer focus:border-teal-400"
            >
              {WATERMARK_FONTS.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => updateField('italic', !watermark.italic)}
                title="Italic"
                className={`w-8 h-8 rounded-lg text-xs font-serif italic font-semibold border transition-colors cursor-pointer ${
                  watermark.italic
                    ? 'bg-teal-400/20 border-teal-400 text-teal-300'
                    : 'bg-[#111724] border-white/[0.08] text-slate-400 hover:text-white'
                }`}
              >
                I
              </button>
              <button
                type="button"
                onClick={() => updateField('uppercase', !watermark.uppercase)}
                title="All Caps"
                className={`w-8 h-8 rounded-lg text-[10px] font-mono font-bold border transition-colors cursor-pointer ${
                  watermark.uppercase
                    ? 'bg-teal-400/20 border-teal-400 text-teal-300'
                    : 'bg-[#111724] border-white/[0.08] text-slate-400 hover:text-white'
                }`}
              >
                AA
              </button>
            </div>
          </div>

          {/* Text Color Swatches */}
          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] text-slate-400">Text Color</span>
            <div className="flex items-center gap-1.5">
              {COLOR_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => updateField('color', hex)}
                  style={{ backgroundColor: hex }}
                  aria-label={`Color ${hex}`}
                  className={`w-5 h-5 rounded-full border transition-transform cursor-pointer ${
                    watermark.color.toUpperCase() === hex
                      ? 'border-teal-300 scale-110 ring-2 ring-teal-400/40'
                      : 'border-white/25 hover:scale-105'
                  }`}
                />
              ))}
              <input
                type="color"
                value={watermark.color}
                onChange={(e) => updateField('color', e.target.value)}
                title="Custom Color"
                className="w-6 h-6 rounded-md bg-transparent border-0 cursor-pointer"
              />
            </div>
          </div>
        </div>
      )}

      {/* Position Grid OR Tile Density */}
      {watermark.styleMode === 'tiled' ? (
        <div className="bg-[#0B0F17] p-3 rounded-xl border border-white/[0.08] space-y-2">
          <div className="flex justify-between text-xs">
            <span className="text-slate-300 font-medium">Tile Grid Density</span>
            <span className="font-mono text-teal-300">
              {watermark.tileDensity} × {watermark.tileDensity}
            </span>
          </div>
          <div className="h-5 flex items-center">
            <input
              type="range"
              min={2}
              max={5}
              step={1}
              value={watermark.tileDensity}
              onChange={(e) => updateField('tileDensity', parseInt(e.target.value, 10))}
              style={{ background: sliderFill(watermark.tileDensity, 2, 5) }}
              className="studio-slider"
            />
          </div>
        </div>
      ) : (
        <div className="bg-[#0B0F17] p-3 rounded-xl border border-white/[0.08] flex items-center justify-between gap-4">
          <div>
            <span className="text-xs font-medium text-white block">Position</span>
            <span className="text-[10px] text-slate-400 capitalize">
              {watermark.position.replace('-', ' ')}
            </span>
          </div>
          {/* 3x3 Visual Anchor Pad */}
          <div className="grid grid-cols-3 gap-1 bg-[#111724] p-1.5 rounded-xl border border-white/[0.08]">
            {POSITION_GRID.map((pos) => {
              const active = watermark.position === pos.id;
              return (
                <button
                  key={pos.id}
                  type="button"
                  title={pos.label}
                  onClick={() => updateField('position', pos.id)}
                  className={`w-6 h-6 rounded-md flex items-center justify-center transition-all cursor-pointer ${
                    active ? 'bg-teal-400 text-slate-950' : 'hover:bg-white/[0.08] text-slate-500'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      active ? 'bg-slate-950' : 'bg-slate-500'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Core Sliders: Size & Opacity */}
      <div className="bg-[#0B0F17] p-3 rounded-xl border border-white/[0.08] space-y-3">
        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-slate-300 font-medium">Size</span>
            <span className="font-mono text-teal-300">{watermark.scale.toFixed(1)}%</span>
          </div>
          <div className="h-5 flex items-center">
            <input
              type="range"
              min={1.2}
              max={8.0}
              step={0.1}
              value={watermark.scale}
              onChange={(e) => updateField('scale', parseFloat(e.target.value))}
              style={{ background: sliderFill(watermark.scale, 1.2, 8.0) }}
              className="studio-slider"
            />
          </div>
        </div>

        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-slate-300 font-medium">Opacity</span>
            <span className="font-mono text-teal-300">{watermark.opacity}%</span>
          </div>
          <div className="h-5 flex items-center">
            <input
              type="range"
              min={10}
              max={100}
              step={1}
              value={watermark.opacity}
              onChange={(e) => updateField('opacity', parseInt(e.target.value, 10))}
              style={{ background: sliderFill(watermark.opacity, 10, 100) }}
              className="studio-slider"
            />
          </div>
        </div>
      </div>

      {/* Collapsible Fine-Tuning */}
      <div className="bg-[#0B0F17] rounded-xl border border-white/[0.08] overflow-hidden">
        <button
          type="button"
          onClick={() => setShowAdvanced((s) => !s)}
          className="w-full px-3 py-2.5 flex items-center justify-between text-xs font-medium text-slate-300 hover:text-white transition-colors cursor-pointer"
        >
          <span>More Options (Angle, Margin, Effects)</span>
          {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showAdvanced && (
          <div className="px-3 pb-3 pt-1 space-y-3 border-t border-white/[0.06]">
            {watermark.styleMode === 'badge' && (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <span className="text-[11px] text-slate-400 block mb-1">Badge Fill</span>
                  <div className="flex items-center gap-1.5">
                    {['#0F172A', '#FFFFFF', '#0D9488', '#18181B'].map((bg) => (
                      <button
                        key={bg}
                        type="button"
                        onClick={() => updateField('badgeColor', bg)}
                        style={{ backgroundColor: bg }}
                        aria-label={`Badge color ${bg}`}
                        className={`w-5 h-5 rounded-md border cursor-pointer ${
                          watermark.badgeColor.toUpperCase() === bg
                            ? 'border-teal-300 ring-1 ring-teal-400'
                            : 'border-white/25'
                        }`}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                    <span>Roundness</span>
                    <span className="font-mono text-slate-300">{watermark.badgeRadius}px</span>
                  </div>
                  <div className="h-5 flex items-center">
                    <input
                      type="range"
                      min={0}
                      max={24}
                      step={1}
                      value={watermark.badgeRadius}
                      onChange={(e) => updateField('badgeRadius', parseInt(e.target.value, 10))}
                      style={{ background: sliderFill(watermark.badgeRadius, 0, 24) }}
                      className="studio-slider"
                    />
                  </div>
                </div>
              </div>
            )}

            <div>
              <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                <span>Tilt Angle</span>
                <span className="font-mono text-slate-300">{watermark.rotation}°</span>
              </div>
              <div className="h-5 flex items-center">
                <input
                  type="range"
                  min={-45}
                  max={45}
                  step={1}
                  value={watermark.rotation}
                  onChange={(e) => updateField('rotation', parseInt(e.target.value, 10))}
                  style={{ background: sliderFill(watermark.rotation, -45, 45) }}
                  className="studio-slider"
                />
              </div>
            </div>

            {watermark.styleMode !== 'tiled' && (
              <div>
                <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                  <span>Edge Space</span>
                  <span className="font-mono text-slate-300">{watermark.marginPct}%</span>
                </div>
                <div className="h-5 flex items-center">
                  <input
                    type="range"
                    min={1}
                    max={12}
                    step={0.5}
                    value={watermark.marginPct}
                    onChange={(e) => updateField('marginPct', parseFloat(e.target.value))}
                    style={{ background: sliderFill(watermark.marginPct, 1, 12) }}
                    className="studio-slider"
                  />
                </div>
              </div>
            )}

            {watermark.styleMode !== 'logo' && (
              <div>
                <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                  <span>Letter Spacing</span>
                  <span className="font-mono text-slate-300">{watermark.letterSpacing}</span>
                </div>
                <div className="h-5 flex items-center">
                  <input
                    type="range"
                    min={0}
                    max={10}
                    step={0.5}
                    value={watermark.letterSpacing}
                    onChange={(e) => updateField('letterSpacing', parseFloat(e.target.value))}
                    style={{ background: sliderFill(watermark.letterSpacing, 0, 10) }}
                    className="studio-slider"
                  />
                </div>
              </div>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => updateField('shadowEnabled', !watermark.shadowEnabled)}
                className={`flex-1 py-2 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                  watermark.shadowEnabled
                    ? 'bg-teal-400/15 border-teal-400/40 text-teal-200'
                    : 'bg-[#111724] border-white/[0.08] text-slate-400'
                }`}
              >
                Drop Shadow
              </button>
              {watermark.styleMode !== 'logo' && watermark.styleMode !== 'badge' && (
                <button
                  type="button"
                  onClick={() => updateField('outlineEnabled', !watermark.outlineEnabled)}
                  className={`flex-1 py-2 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                    watermark.outlineEnabled
                      ? 'bg-teal-400/15 border-teal-400/40 text-teal-200'
                      : 'bg-[#111724] border-white/[0.08] text-slate-400'
                  }`}
                >
                  Text Outline
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {watermark.enabled && watermark.styleMode === 'logo' && !watermark.logoUrl && (
        <p className="text-[11px] text-amber-300/90 px-1">
          Upload a logo image above or switch to Text / Badge mode.
        </p>
      )}
      {!watermark.enabled && watermark.text === DEFAULT_WATERMARK_CONFIG.text && (
        <p className="text-[11px] text-slate-500 px-1">
          Tap any Quick Style or adjust a field to activate the watermark automatically.
        </p>
      )}
    </div>
  );
};
