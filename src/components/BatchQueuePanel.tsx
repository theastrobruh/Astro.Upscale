import React from 'react';
import {
  Archive,
  CheckCircle2,
  Download,
  Loader2,
  Play,
  Plus,
  Trash2,
  AlertCircle,
} from 'lucide-react';
import type {
  BatchItem,
  EnhancementSettings,
  ExportPreset,
  GpuBackend,
} from '../types/upscaler';
import { computeTargetDimensions, formatBytes } from '../types/upscaler';

interface BatchQueuePanelProps {
  items: BatchItem[];
  activeId: string | null;
  settings: EnhancementSettings;
  activePreset: ExportPreset;
  backend: GpuBackend;
  maxTextureSize: number;
  isBatchRunning: boolean;
  watermarkEnabled?: boolean;
  watermarkSummary?: string;
  onSelectItem: (id: string) => void;
  onRemoveItem: (id: string) => void;
  onAddFiles: () => void;
  onProcessAll: () => void;
  onProcessOne: (id: string) => void;
  onDownloadItem: (item: BatchItem) => void;
  onDownloadZip: () => void;
  onClearCompleted: () => void;
}

export const BatchQueuePanel: React.FC<BatchQueuePanelProps> = ({
  items,
  activeId,
  settings,
  activePreset,
  backend,
  maxTextureSize,
  isBatchRunning,
  watermarkEnabled = false,
  watermarkSummary,
  onSelectItem,
  onRemoveItem,
  onAddFiles,
  onProcessAll,
  onProcessOne,
  onDownloadItem,
  onDownloadZip,
  onClearCompleted,
}) => {
  const completedItems = items.filter((i) => i.status === 'done' && i.outputBlob);
  const readyCount = items.filter((i) => i.status === 'ready' || i.status === 'error').length;

  return (
    <div className="space-y-6">
      {/* Top Batch Summary Strip (Mobile & Desktop Dashboard Widgets) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-[#1B3355] bg-[#091529] p-4">
          <div className="text-xs text-slate-400">Queued Images</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-100">
            {items.length}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {readyCount} pending · {completedItems.length} rendered
          </div>
        </div>

        <div className="rounded-2xl border border-[#1B3355] bg-[#091529] p-4">
          <div className="text-xs text-slate-400">Active Preset</div>
          <div className="mt-1 text-base font-semibold text-teal-300 truncate">
            {activePreset.name}
          </div>
          <div className="mt-1 text-xs text-slate-400 font-mono truncate">
            {activePreset.format.replace('image/', '').toUpperCase()} ·{' '}
            {Math.round(activePreset.quality * 100)}%
            {watermarkEnabled && (
              <span className="text-teal-300"> · {watermarkSummary || 'Watermark'}</span>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-[#1B3355] bg-[#091529] p-4">
          <div className="text-xs text-slate-400">Target Scale</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-100">
            {settings.scaleMode === 'uhd4k'
              ? '4K UHD'
              : settings.scaleMode === 'dci4k'
              ? '4K DCI'
              : settings.scaleMode.toUpperCase()}
          </div>
          <div className="mt-1 text-xs text-slate-400">Local GPU offscreen pass</div>
        </div>

        <div className="rounded-2xl border border-[#1B3355] bg-[#091529] p-4">
          <div className="text-xs text-slate-400">Compute Engine</div>
          <div className="mt-1 text-2xl font-semibold font-mono text-slate-100 uppercase">
            {backend}
          </div>
          <div className="mt-1 text-xs text-slate-400">Offline zero-upload</div>
        </div>
      </div>

      {/* Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onProcessAll}
            disabled={isBatchRunning || items.length === 0}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-teal-400 to-teal-500 text-slate-950 font-semibold text-sm flex items-center gap-2 hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed transition whitespace-nowrap"
          >
            {isBatchRunning ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Play className="w-4 h-4 fill-current" />
            )}
            <span>{isBatchRunning ? 'Upscaling Batch...' : 'Upscale All to 4K'}</span>
          </button>

          <button
            type="button"
            onClick={onAddFiles}
            className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#1F3A60] bg-[#0B182E] text-slate-200 text-sm font-medium flex items-center gap-2 hover:border-teal-400/50 transition whitespace-nowrap"
          >
            <Plus className="w-4 h-4 text-teal-300" />
            <span>Add Photos</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {completedItems.length > 0 && (
            <>
              <button
                type="button"
                onClick={onDownloadZip}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-teal-400/40 bg-teal-400/10 text-teal-200 text-sm font-semibold flex items-center gap-2 hover:bg-teal-400/20 transition whitespace-nowrap"
              >
                <Archive className="w-4 h-4" />
                <span>Download ZIP ({completedItems.length})</span>
              </button>

              <button
                type="button"
                onClick={onClearCompleted}
                className="min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-slate-200 transition whitespace-nowrap"
              >
                Reset Status
              </button>
            </>
          )}
        </div>
      </div>

      {/* Queue List */}
      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#24436D] bg-[#081325]/60 p-10 text-center">
          <p className="text-sm text-slate-300">No photos in the batch queue yet.</p>
          <button
            type="button"
            onClick={onAddFiles}
            className="mt-4 min-h-[44px] px-5 py-2 rounded-xl bg-teal-400/15 text-teal-200 border border-teal-400/30 text-sm font-medium hover:bg-teal-400/25 transition"
          >
            Import RAW or Image Files
          </button>
        </div>
      ) : (
        <div className="divide-y divide-[#172C4B] rounded-2xl border border-[#1B3355] bg-[#091529] overflow-hidden">
          {items.map((item) => {
            const target = computeTargetDimensions(
              item.width,
              item.height,
              settings.scaleMode,
              maxTextureSize
            );
            const isSelected = item.id === activeId;

            return (
              <div
                key={item.id}
                className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 transition ${
                  isSelected ? 'bg-teal-400/[0.06]' : 'hover:bg-[#0D1E38]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectItem(item.id)}
                  className="flex items-center gap-3.5 text-left min-w-0 flex-1"
                >
                  <img
                    src={item.srcUrl}
                    alt={item.name}
                    referrerPolicy="no-referrer"
                    className="w-16 h-12 rounded-lg object-cover border border-[#1E3A5F] shrink-0 bg-[#060E1C]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-slate-100 truncate">
                        {item.name}
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400 font-mono tabular-nums">
                      <span>{item.metadata.formatLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {item.width}×{item.height} → {item.outputWidth ?? target.width}×
                        {item.outputHeight ?? target.height}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatBytes(item.outputBlob ? item.outputBlob.size : item.fileSizeBytes)}</span>
                      {item.renderTimeMs !== undefined && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-teal-300">{item.renderTimeMs.toFixed(0)} ms</span>
                        </>
                      )}
                    </div>
                  </div>
                </button>

                <div className="flex items-center justify-end gap-2 shrink-0">
                  {item.status === 'processing' && (
                    <div className="flex items-center gap-2 text-xs text-teal-300 font-mono tabular-nums px-2">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{item.progress}%</span>
                    </div>
                  )}

                  {item.status === 'error' && (
                    <span className="flex items-center gap-1 text-xs text-rose-400 px-2">
                      <AlertCircle className="w-4 h-4" />
                      <span>Failed</span>
                    </span>
                  )}

                  {item.status === 'done' && item.outputBlob ? (
                    <button
                      type="button"
                      onClick={() => onDownloadItem(item)}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-teal-400/15 border border-teal-400/35 text-teal-200 text-xs font-semibold flex items-center gap-1.5 hover:bg-teal-400/25 transition whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Save {item.outputFormatLabel}</span>
                      <Download className="w-3.5 h-3.5 ml-0.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isBatchRunning || item.status === 'processing'}
                      onClick={() => onProcessOne(item.id)}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#22406A] bg-[#0D1D36] text-slate-200 text-xs font-medium hover:border-teal-400/50 hover:text-teal-200 disabled:opacity-45 transition whitespace-nowrap"
                    >
                      Upscale
                    </button>
                  )}

                  <button
                    type="button"
                    aria-label={`Remove ${item.name}`}
                    onClick={() => onRemoveItem(item.id)}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
