import React, { useMemo, useState } from 'react';
import { Download, Loader2, Sparkles, X } from 'lucide-react';
import type {
  BatchItem,
  EnhancementSettings,
  ExportFormat,
  ExportPreset,
  GpuBackend,
} from '../types/upscaler';
import { computeTargetDimensions } from '../types/upscaler';

interface ExportModalProps {
  isOpen: boolean;
  item: BatchItem | null;
  settings: EnhancementSettings;
  presets: ExportPreset[];
  activePreset: ExportPreset;
  backend: GpuBackend;
  maxTextureSize: number;
  isExporting: boolean;
  watermarkEnabled?: boolean;
  watermarkSummary?: string;
  onClose: () => void;
  onSelectPreset: (preset: ExportPreset) => void;
  onExport: (override?: ExportPreset) => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  item,
  settings,
  presets,
  activePreset,
  backend,
  maxTextureSize,
  isExporting,
  watermarkEnabled = false,
  watermarkSummary,
  onClose,
  onSelectPreset,
  onExport,
}) => {
  const [customFormat, setCustomFormat] = useState<ExportFormat>(activePreset.format);
  const [customQuality, setCustomQuality] = useState<number>(Math.round(activePreset.quality * 100));

  const targetDims = useMemo(() => {
    if (!item) return { width: 3840, height: 2160 };
    return computeTargetDimensions(item.width, item.height, settings.scaleMode, maxTextureSize);
  }, [item, settings.scaleMode, maxTextureSize]);

  if (!isOpen || !item) return null;

  const handleApplyPreset = (preset: ExportPreset) => {
    onSelectPreset(preset);
    setCustomFormat(preset.format);
    setCustomQuality(Math.round(preset.quality * 100));
  };

  const handleConfirmExport = () => {
    const finalPreset: ExportPreset = {
      ...activePreset,
      format: customFormat,
      quality: customQuality / 100,
      scaleMode: settings.scaleMode,
    };
    onExport(finalPreset);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#101520] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-white">Export Upscaled Master</h3>
            <p className="text-[11px] text-slate-400 mt-0.5 truncate max-w-[260px]">
              {item.name} · {backend.toUpperCase()} GPU
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Resolution Summary */}
          <div className="rounded-xl border border-teal-400/25 bg-[#0B1524] p-3.5 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-slate-400">Output Dimensions</div>
              <div className="text-base font-mono font-semibold tabular-nums text-teal-300 mt-0.5">
                {targetDims.width} × {targetDims.height} px
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-slate-400">Source · Mark</div>
              <div className="text-xs font-mono tabular-nums text-slate-300 mt-0.5">
                {item.width} × {item.height}
                {watermarkEnabled ? (
                  <span className="text-teal-300"> · {watermarkSummary || 'Watermark'}</span>
                ) : (
                  <span className="text-slate-500"> · Clean</span>
                )}
              </div>
            </div>
          </div>

          {/* Quick Preset Selector */}
          <div>
            <div className="text-xs font-medium text-slate-300 mb-2">Quick Conversion Preset</div>
            <div className="grid grid-cols-2 gap-2 max-h-[150px] overflow-y-auto studio-scroll pr-0.5">
              {presets.map((p) => {
                const selected = p.id === activePreset.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleApplyPreset(p)}
                    className={`rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-teal-400/60 bg-teal-400/12 text-white'
                        : 'border-white/[0.08] bg-[#0B0F17] text-slate-300 hover:border-white/20'
                    }`}
                  >
                    <div className="text-xs font-semibold truncate">{p.name}</div>
                    <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                      {p.format.replace('image/', '').toUpperCase()} ·{' '}
                      {p.format === 'image/png' ? 'Lossless' : `${Math.round(p.quality * 100)}%`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Format & Quality Override */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1.5">File Format</label>
              <select
                value={customFormat}
                onChange={(e) => setCustomFormat(e.target.value as ExportFormat)}
                className="w-full h-10 rounded-xl border border-white/[0.1] bg-[#090D15] px-3 text-xs text-slate-100 focus:outline-none focus:border-teal-400"
              >
                <option value="image/png">PNG (Lossless)</option>
                <option value="image/webp">WebP</option>
                <option value="image/jpeg">JPEG</option>
                <option value="image/avif">AVIF</option>
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs text-slate-300">Quality</label>
                <span className="text-xs font-mono tabular-nums text-teal-300">
                  {customFormat === 'image/png' ? '100%' : `${customQuality}%`}
                </span>
              </div>
              <div className="h-10 flex items-center">
                <input
                  type="range"
                  min={60}
                  max={100}
                  disabled={customFormat === 'image/png'}
                  value={customFormat === 'image/png' ? 100 : customQuality}
                  onChange={(e) => setCustomQuality(Number(e.target.value))}
                  style={{
                    background: `linear-gradient(to right, #2DD4BF 0%, #2DD4BF ${
                      customFormat === 'image/png'
                        ? 100
                        : ((customQuality - 60) / 40) * 100
                    }%, #1A2436 ${
                      customFormat === 'image/png'
                        ? 100
                        : ((customQuality - 60) / 40) * 100
                    }%, #1A2436 100%)`,
                  }}
                  className="studio-slider disabled:opacity-45"
                />
              </div>
            </div>
          </div>

          {/* Primary Download CTA */}
          <button
            type="button"
            disabled={isExporting}
            onClick={handleConfirmExport}
            className="w-full h-11 rounded-xl bg-gradient-to-r from-teal-400 to-teal-500 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 hover:brightness-110 active:scale-[0.98] disabled:opacity-50 transition cursor-pointer"
          >
            {isExporting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            <span>
              {isExporting
                ? 'Rendering 4K Master...'
                : `Export ${customFormat.replace('image/', '').toUpperCase()}`}
            </span>
          </button>

          <p className="text-[11px] text-center text-slate-400 flex items-center justify-center gap-1.5">
            <Sparkles className="w-3 h-3 text-teal-400" />
            <span>Processed 100% locally — ready for Astro.Studio color grading</span>
          </p>
        </div>
      </div>
    </div>
  );
};
