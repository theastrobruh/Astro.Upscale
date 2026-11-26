import React, { useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import type { ExportFormat, ExportPreset, ScaleMode } from '../types/upscaler';

interface ExportPresetsPanelProps {
  presets: ExportPreset[];
  activePresetId: string;
  compact?: boolean;
  onSelectPreset: (preset: ExportPreset) => void;
  onCreatePreset: (preset: ExportPreset) => void;
  onDeletePreset: (id: string) => void;
  onExportCurrentWithPreset?: (preset: ExportPreset) => void;
}

export const ExportPresetsPanel: React.FC<ExportPresetsPanelProps> = ({
  presets,
  activePresetId,
  compact = false,
  onSelectPreset,
  onCreatePreset,
  onDeletePreset,
  onExportCurrentWithPreset,
}) => {
  const [showBuilder, setShowBuilder] = useState(false);
  const [name, setName] = useState('');
  const [format, setFormat] = useState<ExportFormat>('image/webp');
  const [quality, setQuality] = useState(92);
  const [scaleMode, setScaleMode] = useState<ScaleMode>('uhd4k');
  const [suffix, setSuffix] = useState('_4K_custom');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;

    const newPreset: ExportPreset = {
      id: `custom-${Date.now()}`,
      name: cleanName,
      description: `Custom ${format.replace('image/', '').toUpperCase()} export at ${quality}% quality`,
      format,
      quality: quality / 100,
      scaleMode,
      suffix: suffix.trim() || '_4K',
      isCustom: true,
    };

    onCreatePreset(newPreset);
    onSelectPreset(newPreset);
    setName('');
    setShowBuilder(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">Export &amp; Format Conversion Presets</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            One-click format conversion and scale targets saved offline in your browser.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowBuilder((v) => !v)}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-teal-400/35 bg-teal-400/10 text-teal-200 text-xs font-semibold flex items-center gap-1.5 hover:bg-teal-400/20 transition whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>New Custom Preset</span>
        </button>
      </div>

      {showBuilder && (
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-[#24436D] bg-[#0B1930] p-4 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1.5">Preset Name</label>
              <input
                type="text"
                required
                placeholder="e.g. Client Web Delivery"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#1E3A5F] bg-[#060E1C] px-3 text-sm text-slate-100 focus:outline-none focus:border-teal-400"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1.5">Output Format</label>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as ExportFormat)}
                className="w-full min-h-[44px] rounded-xl border border-[#1E3A5F] bg-[#060E1C] px-3 text-sm text-slate-100 focus:outline-none focus:border-teal-400"
              >
                <option value="image/png">PNG (Lossless 16-bit/8-bit)</option>
                <option value="image/webp">WebP (Modern Compact)</option>
                <option value="image/jpeg">JPEG (Universal Print / Lab)</option>
                <option value="image/avif">AVIF (Next-Gen HDR)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1.5">Target Scale</label>
              <select
                value={scaleMode}
                onChange={(e) => setScaleMode(e.target.value as ScaleMode)}
                className="w-full min-h-[44px] rounded-xl border border-[#1E3A5F] bg-[#060E1C] px-3 text-sm text-slate-100 focus:outline-none focus:border-teal-400"
              >
                <option value="uhd4k">4K UHD (3840px long edge)</option>
                <option value="dci4k">4K DCI (4096px long edge)</option>
                <option value="2x">2× Upscale</option>
                <option value="3x">3× Upscale</option>
                <option value="4x">4× Upscale</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1.5">Filename Suffix</label>
              <input
                type="text"
                value={suffix}
                onChange={(e) => setSuffix(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#1E3A5F] bg-[#060E1C] px-3 text-sm font-mono text-slate-100 focus:outline-none focus:border-teal-400"
              />
            </div>
          </div>

          {format !== 'image/png' && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs text-slate-300">Compression Quality</label>
                <span className="text-xs font-mono tabular-nums text-teal-300">{quality}%</span>
              </div>
              <input
                type="range"
                min={60}
                max={100}
                value={quality}
                onChange={(e) => setQuality(Number(e.target.value))}
                style={{
                  background: `linear-gradient(to right, #2DD4BF 0%, #14B8A6 ${((quality - 60) / 40) * 100}%, #1A2436 ${((quality - 60) / 40) * 100}%, #1A2436 100%)`,
                }}
                className="studio-slider"
              />
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowBuilder(false)}
              className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-medium text-slate-300 hover:text-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 rounded-xl bg-teal-400 text-slate-950 text-xs font-semibold hover:brightness-110 transition"
            >
              Save Preset
            </button>
          </div>
        </form>
      )}

      <div
        className={
          compact
            ? 'grid grid-cols-1 gap-2.5'
            : 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3'
        }
      >
        {presets.map((preset) => {
          const active = preset.id === activePresetId;
          return (
            <div
              key={preset.id}
              className={`rounded-2xl border p-4 transition flex flex-col justify-between gap-3 ${
                active
                  ? 'border-teal-400/65 bg-gradient-to-br from-teal-400/12 to-[#0A182E]'
                  : 'border-[#1B3355] bg-[#091529] hover:border-[#2B4E80]'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectPreset(preset)}
                    className="text-left flex-1 min-w-0"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-100 truncate">
                        {preset.name}
                      </span>
                      {active && <Check className="w-4 h-4 text-teal-300 shrink-0" />}
                    </div>
                    <div className="mt-1 text-xs font-mono tabular-nums text-teal-300/90">
                      {preset.format.replace('image/', '').toUpperCase()} ·{' '}
                      {preset.format === 'image/png'
                        ? 'Lossless'
                        : `${Math.round(preset.quality * 100)}%`}{' '}
                      · {preset.scaleMode.toUpperCase()}
                    </div>
                  </button>

                  {preset.isCustom && (
                    <button
                      type="button"
                      aria-label={`Delete ${preset.name}`}
                      onClick={() => onDeletePreset(preset.id)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <p className="mt-2 text-xs text-slate-400 leading-relaxed">{preset.description}</p>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onSelectPreset(preset)}
                  className={`flex-1 min-h-[44px] rounded-xl text-xs font-semibold transition ${
                    active
                      ? 'bg-teal-400/20 text-teal-200 border border-teal-400/40'
                      : 'bg-[#0E203C] text-slate-200 border border-[#1E3A5F] hover:border-teal-400/40'
                  }`}
                >
                  {active ? 'Selected Preset' : 'Use Preset'}
                </button>
                {onExportCurrentWithPreset && (
                  <button
                    type="button"
                    onClick={() => onExportCurrentWithPreset(preset)}
                    className="min-h-[44px] px-3.5 rounded-xl bg-teal-400 text-slate-950 text-xs font-semibold hover:brightness-110 transition whitespace-nowrap"
                  >
                    Convert Now
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
