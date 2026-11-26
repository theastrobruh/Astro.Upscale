import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  ChevronUp,
  Cpu,
  Download,
  FileImage,
  FolderPlus,
  Layers,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Stamp,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import { BatchQueuePanel } from './components/BatchQueuePanel';
import { BrandMark } from './components/BrandMark';
import { ComparisonViewport } from './components/ComparisonViewport';
import { EnhancementControls } from './components/EnhancementControls';
import { ExportModal } from './components/ExportModal';
import { ExportPresetsPanel } from './components/ExportPresetsPanel';
import { HardwareBackendPanel } from './components/HardwareBackendPanel';
import { PWAInstallButton } from './components/PWAInstallButton';
import { StudioIntroGate } from './components/StudioIntroGate';
import { WatermarkPanel } from './components/WatermarkPanel';
import { SAMPLE_ASSETS } from './data/samples';
import { probeBackendCapabilities, upscaleAndEncodeImage } from './engine/gpuUpscaler';
import { decodeImageFile, loadSampleImage } from './engine/rawDecoder';
import { createBatchZipBlob } from './engine/zipWriter';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import type {
  BackendCapabilities,
  BatchItem,
  EnhancementSettings,
  ExportPreset,
  GpuBackend,
  WatermarkConfig,
} from './types/upscaler';
import {
  BUILTIN_EXPORT_PRESETS,
  DEFAULT_SETTINGS,
  DEFAULT_WATERMARK_CONFIG,
  computeTargetDimensions,
  formatBytes,
  getExtensionForFormat,
} from './types/upscaler';

type EditorTab = 'enhance' | 'tone' | 'watermark' | 'presets' | 'engine';
type NavTab = EditorTab | 'batch';
type WorkspaceMode = 'editor' | 'batch';

const TOOL_META: Record<EditorTab, { title: string; subtitle: string }> = {
  enhance: {
    title: 'Enhance & Scale',
    subtitle: '4K reconstruction, denoise & film grain',
  },
  tone: {
    title: 'RAW Tone',
    subtitle: 'Exposure, local clarity & color vibrance',
  },
  watermark: {
    title: 'Watermark',
    subtitle: 'Text signature, badge, tiled guard & custom logo',
  },
  presets: {
    title: 'Export Presets',
    subtitle: 'Format conversion & custom profiles',
  },
  engine: {
    title: 'GPU & Offline',
    subtitle: 'Compute backend & standalone app status',
  },
};

const CUSTOM_PRESETS_STORAGE_KEY = 'astro_upscale_custom_presets_v1';
const WATERMARK_STORAGE_KEY = 'astro_upscale_watermark_v1';

export default function App() {
  const isOnline = useOnlineStatus();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>('editor');
  const [activeTab, setActiveTab] = useState<EditorTab>('enhance');
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [showWelcomeGuide, setShowWelcomeGuide] = useState(false);

  const [settings, setSettings] = useState<EnhancementSettings>(DEFAULT_SETTINGS);
  const [items, setItems] = useState<BatchItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [isLoadingSamples, setIsLoadingSamples] = useState(true);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const [isExportingSingle, setIsExportingSingle] = useState(false);
  const [toastMessage, setToastMessage] = useState<{ text: string; tone: 'info' | 'error' } | null>(
    null
  );

  const [capabilities, setCapabilities] = useState<BackendCapabilities>({
    webgpuAvailable: false,
    webgpuAdapterName: 'Probing hardware...',
    webgl2Available: true,
    webgl2Renderer: 'Detecting GPU...',
    maxTextureSize: 8192,
    cpuThreads: 4,
  });
  const [backend, setBackend] = useState<GpuBackend>('webgl2');

  const [watermark, setWatermark] = useState<WatermarkConfig>(() => {
    try {
      const raw = localStorage.getItem(WATERMARK_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<WatermarkConfig>;
        const safeLogoUrl =
          parsed.logoUrl && !parsed.logoUrl.startsWith('blob:') ? parsed.logoUrl : null;
        return {
          ...DEFAULT_WATERMARK_CONFIG,
          ...parsed,
          logoUrl: safeLogoUrl,
          logoName: safeLogoUrl ? parsed.logoName ?? null : null,
        };
      }
    } catch {
      // ignore corrupted storage
    }
    return DEFAULT_WATERMARK_CONFIG;
  });
  const [loadedLogoImg, setLoadedLogoImg] = useState<HTMLImageElement | null>(null);

  const [customPresets, setCustomPresets] = useState<ExportPreset[]>(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_PRESETS_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as ExportPreset[]) : [];
    } catch {
      return [];
    }
  });
  const allPresets = useMemo(
    () => [...BUILTIN_EXPORT_PRESETS, ...customPresets],
    [customPresets]
  );
  const [activePresetId, setActivePresetId] = useState<string>(BUILTIN_EXPORT_PRESETS[0].id);
  const activePreset = useMemo(
    () => allPresets.find((p) => p.id === activePresetId) ?? BUILTIN_EXPORT_PRESETS[0],
    [allPresets, activePresetId]
  );

  const showToast = useCallback((text: string, tone: 'info' | 'error' = 'info') => {
    setToastMessage({ text, tone });
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 4000);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_PRESETS_STORAGE_KEY, JSON.stringify(customPresets));
    } catch {
      // ignore storage quota errors
    }
  }, [customPresets]);

  useEffect(() => {
    try {
      localStorage.setItem(WATERMARK_STORAGE_KEY, JSON.stringify(watermark));
    } catch {
      // ignore storage quota errors
    }
  }, [watermark]);

  useEffect(() => {
    if (!watermark.logoUrl) {
      setLoadedLogoImg(null);
      return;
    }
    let active = true;
    const img = new Image();
    img.onload = () => {
      if (active) setLoadedLogoImg(img);
    };
    img.onerror = () => {
      if (active) setLoadedLogoImg(null);
    };
    img.src = watermark.logoUrl;
    return () => {
      active = false;
    };
  }, [watermark.logoUrl]);

  useEffect(() => {
    probeBackendCapabilities().then((caps) => {
      setCapabilities(caps);
      if (caps.webgpuAvailable) {
        setBackend('webgpu');
      } else if (caps.webgl2Available) {
        setBackend('webgl2');
      } else {
        setBackend('cpu');
      }
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function bootSamples() {
      const loaded: BatchItem[] = [];
      for (const sample of SAMPLE_ASSETS) {
        try {
          const { bitmap, metadata } = await loadSampleImage(sample.url);
          loaded.push({
            id: sample.id,
            name: sample.name,
            fileSizeBytes: bitmap.width * bitmap.height * 2,
            srcUrl: sample.url,
            bitmap,
            width: bitmap.width,
            height: bitmap.height,
            metadata: {
              ...metadata,
              cameraMake: sample.cameraMake,
              cameraModel: sample.cameraModel,
              iso: sample.iso,
              aperture: sample.aperture,
              shutter: sample.shutter,
            },
            status: 'ready',
            progress: 0,
          });
        } catch {
          // ignore
        }
      }
      if (!cancelled) {
        setItems(loaded);
        if (loaded.length > 0) setActiveId(loaded[0].id);
        setIsLoadingSamples(false);
      }
    }
    bootSamples();
    return () => {
      cancelled = true;
    };
  }, []);

  const activeItem = useMemo(
    () => items.find((i) => i.id === activeId) ?? items[0] ?? null,
    [items, activeId]
  );

  const activeTargetDims = useMemo(() => {
    if (!activeItem) return null;
    return computeTargetDimensions(
      activeItem.width,
      activeItem.height,
      settings.scaleMode,
      capabilities.maxTextureSize
    );
  }, [activeItem, settings.scaleMode, capabilities.maxTextureSize]);

  const handleFilesSelected = async (files: FileList | File[]) => {
    const fileList = Array.from(files);
    if (fileList.length === 0) return;

    const added: BatchItem[] = [];
    for (const file of fileList) {
      try {
        const decoded = await decodeImageFile(file);
        added.push({
          id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          fileSizeBytes: file.size,
          srcUrl: decoded.srcUrl,
          bitmap: decoded.bitmap,
          width: decoded.bitmap.width,
          height: decoded.bitmap.height,
          metadata: decoded.metadata,
          status: 'ready',
          progress: 0,
        });
      } catch (err) {
        showToast(err instanceof Error ? err.message : `Failed to load ${file.name}`, 'error');
      }
    }

    if (added.length > 0) {
      setItems((prev) => [...added, ...prev]);
      setActiveId(added[0].id);
      showToast(
        added.length === 1
          ? `Loaded ${added[0].name} (${added[0].width}×${added[0].height})`
          : `Added ${added.length} images to queue`
      );
    }
  };

  const triggerDownloadBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const buildOutputFilename = (
    sourceName: string,
    preset: ExportPreset,
    actualFormatLabel?: string
  ) => {
    const base = sourceName.replace(/\.[^.]+$/, '');
    const ext = actualFormatLabel
      ? actualFormatLabel.toLowerCase() === 'jpeg'
        ? 'jpg'
        : actualFormatLabel.toLowerCase()
      : getExtensionForFormat(preset.format);
    return `${base}${preset.suffix}.${ext}`;
  };

  const processSingleItem = async (
    id: string,
    presetOverride?: ExportPreset,
    autoDownload = false
  ) => {
    const targetItem = items.find((i) => i.id === id);
    if (!targetItem) return;

    const preset = presetOverride ?? activePreset;
    const effectiveSettings: EnhancementSettings = presetOverride
      ? { ...settings, scaleMode: presetOverride.scaleMode }
      : settings;

    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, status: 'processing', progress: 10 } : it))
    );

    try {
      const result = await upscaleAndEncodeImage({
        bitmap: targetItem.bitmap,
        settings: effectiveSettings,
        backend,
        maxTextureSize: capabilities.maxTextureSize,
        format: preset.format,
        quality: preset.quality,
        watermark,
        loadedLogoImg,
        onProgress: (pct) => {
          setItems((prev) => prev.map((it) => (it.id === id ? { ...it, progress: pct } : it)));
        },
      });

      setItems((prev) =>
        prev.map((it) =>
          it.id === id
            ? {
                ...it,
                status: 'done',
                progress: 100,
                outputBlob: result.blob,
                outputWidth: result.width,
                outputHeight: result.height,
                renderTimeMs: result.renderTimeMs,
                outputFormatLabel: result.actualFormatLabel,
              }
            : it
        )
      );

      if (autoDownload) {
        const outName = buildOutputFilename(targetItem.name, preset, result.actualFormatLabel);
        triggerDownloadBlob(result.blob, outName);
        showToast(
          `Saved ${outName} (${result.width}×${result.height} · ${formatBytes(result.blob.size)})`
        );
      }
    } catch (err) {
      setItems((prev) =>
        prev.map((it) =>
          it.id === id
            ? {
                ...it,
                status: 'error',
                progress: 0,
                errorMessage: err instanceof Error ? err.message : 'Processing failed',
              }
            : it
        )
      );
      showToast('Upscale failed for image', 'error');
    }
  };

  const handleExportActive = async (presetOverride?: ExportPreset) => {
    if (!activeItem || isExportingSingle) return;
    setIsExportingSingle(true);
    await processSingleItem(activeItem.id, presetOverride ?? activePreset, true);
    setIsExportingSingle(false);
    setIsExportModalOpen(false);
  };

  const handleProcessBatchAll = async () => {
    if (isBatchRunning || items.length === 0) return;
    setIsBatchRunning(true);
    for (const item of items) {
      await processSingleItem(item.id, activePreset, false);
    }
    setIsBatchRunning(false);
    showToast(`Batch complete — ${items.length} images upscaled`);
  };

  const handleDownloadZip = async () => {
    const doneItems = items.filter((i) => i.status === 'done' && i.outputBlob);
    if (doneItems.length === 0) return;
    const entries = doneItems.map((it) => ({
      filename: buildOutputFilename(it.name, activePreset, it.outputFormatLabel),
      blob: it.outputBlob!,
    }));
    const zipBlob = await createBatchZipBlob(entries);
    triggerDownloadBlob(zipBlob, `AstroUpscale_4K_Batch_${doneItems.length}_photos.zip`);
    showToast(`Exported ${doneItems.length} 4K images in ZIP archive`);
  };

  const handleSelectPreset = (preset: ExportPreset) => {
    setActivePresetId(preset.id);
    setSettings((prev) => ({ ...prev, scaleMode: preset.scaleMode }));
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => {
      const next = prev.filter((it) => it.id !== id);
      if (activeId === id) {
        setActiveId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const switchDesktopTab = (tab: EditorTab) => {
    setWorkspaceMode('editor');
    setActiveTab(tab);
  };

  const switchMobileTab = (tab: EditorTab) => {
    setWorkspaceMode('editor');
    if (activeTab === tab && mobileSheetOpen) {
      setMobileSheetOpen(false);
    } else {
      setActiveTab(tab);
      setMobileSheetOpen(true);
    }
  };

  const desktopNavItems: {
    id: NavTab;
    label: string;
    icon: React.FC<{ className?: string }>;
  }[] = [
    { id: 'enhance', label: 'Enhance', icon: Sparkles },
    { id: 'tone', label: 'RAW Tone', icon: SlidersHorizontal },
    { id: 'watermark', label: 'Watermark', icon: Stamp },
    { id: 'presets', label: 'Presets', icon: FileImage },
    { id: 'batch', label: 'Batch', icon: Layers },
    { id: 'engine', label: 'Engine', icon: Cpu },
  ];

  // Clean 5-tab mobile bottom bar matching Astro.Studio (Engine controls remain inside Presets on mobile)
  const mobileNavItems: {
    id: NavTab;
    mobileLabel: string;
    icon: React.FC<{ className?: string }>;
  }[] = [
    { id: 'enhance', mobileLabel: 'Enhance', icon: Sparkles },
    { id: 'tone', mobileLabel: 'Tone', icon: SlidersHorizontal },
    { id: 'watermark', mobileLabel: 'Mark', icon: Stamp },
    { id: 'presets', mobileLabel: 'Presets', icon: FileImage },
    { id: 'batch', mobileLabel: 'Batch', icon: Layers },
  ];

  const watermarkSummary = useMemo(() => {
    if (!watermark.enabled) return undefined;
    if (watermark.styleMode === 'logo') return watermark.logoName || 'Logo Mark';
    return `${watermark.styleMode.charAt(0).toUpperCase() + watermark.styleMode.slice(1)} Mark`;
  }, [watermark.enabled, watermark.styleMode, watermark.logoName]);

  const renderQuickDetailBar = (compact = false) => (
    <div
      className={`shrink-0 border-b border-white/[0.08] bg-[#0C1018] ${
        compact ? 'px-4 py-2.5' : 'px-4 py-3'
      } space-y-2`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-teal-400 shrink-0" />
          <span className="text-xs font-semibold text-white truncate">Detail Recovery</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs font-mono font-semibold tabular-nums text-teal-300">
            {settings.detailRecovery}%
          </span>
          {settings.detailRecovery !== DEFAULT_SETTINGS.detailRecovery && (
            <button
              type="button"
              onClick={() =>
                setSettings((prev) => ({ ...prev, detailRecovery: DEFAULT_SETTINGS.detailRecovery }))
              }
              className="px-2 py-0.5 rounded-md bg-[#161D2B] hover:bg-[#1E283B] border border-white/10 text-[10px] font-mono text-slate-200 transition-colors whitespace-nowrap cursor-pointer"
            >
              Reset {DEFAULT_SETTINGS.detailRecovery}%
            </button>
          )}
        </div>
      </div>
      <div className="h-5 flex items-center">
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={settings.detailRecovery}
          aria-label="Detail Recovery"
          onChange={(e) =>
            setSettings((prev) => ({ ...prev, detailRecovery: parseInt(e.target.value, 10) }))
          }
          style={{
            background: `linear-gradient(to right, #2DD4BF 0%, #14B8A6 ${settings.detailRecovery}%, #1A2436 ${settings.detailRecovery}%, #1A2436 100%)`,
          }}
          className="studio-slider"
        />
      </div>
    </div>
  );

  const renderInspectorBody = () => {
    if (activeTab === 'enhance') {
      return (
        <EnhancementControls
          settings={settings}
          section="enhance"
          onChange={setSettings}
          onReset={() => setSettings(DEFAULT_SETTINGS)}
        />
      );
    }
    if (activeTab === 'tone') {
      return (
        <EnhancementControls
          settings={settings}
          section="tone"
          onChange={setSettings}
          onReset={() => setSettings(DEFAULT_SETTINGS)}
        />
      );
    }
    if (activeTab === 'watermark') {
      return (
        <WatermarkPanel
          watermark={watermark}
          onChange={setWatermark}
          onReset={() => setWatermark({ ...DEFAULT_WATERMARK_CONFIG, enabled: true })}
        />
      );
    }
    if (activeTab === 'presets') {
      return (
        <div className="space-y-6">
          <ExportPresetsPanel
            presets={allPresets}
            activePresetId={activePresetId}
            compact
            onSelectPreset={handleSelectPreset}
            onCreatePreset={(preset) => setCustomPresets((prev) => [...prev, preset])}
            onDeletePreset={(id) => {
              setCustomPresets((prev) => prev.filter((p) => p.id !== id));
              if (activePresetId === id) setActivePresetId(BUILTIN_EXPORT_PRESETS[0].id);
            }}
            onExportCurrentWithPreset={
              activeItem
                ? (preset) => {
                    handleSelectPreset(preset);
                    handleExportActive(preset);
                  }
                : undefined
            }
          />
          <div className="lg:hidden pt-4 border-t border-white/[0.08]">
            <HardwareBackendPanel
              backend={backend}
              capabilities={capabilities}
              compact
              onSelectBackend={(next) => {
                setBackend(next);
                showToast(`Switched compute backend to ${next.toUpperCase()}`);
              }}
              onOpenWelcomeGuide={() => setShowWelcomeGuide(true)}
            />
          </div>
        </div>
      );
    }
    return (
      <HardwareBackendPanel
        backend={backend}
        capabilities={capabilities}
        compact
        onSelectBackend={(next) => {
          setBackend(next);
          showToast(`Switched compute backend to ${next.toUpperCase()}`);
        }}
        onOpenWelcomeGuide={() => setShowWelcomeGuide(true)}
      />
    );
  };

  return (
    <MotionConfig reducedMotion="user">
      <div
        className="h-[100dvh] w-screen overflow-hidden flex flex-col bg-[#080B10] text-[#F3F4F6] relative"
        style={{
          backgroundImage:
            'radial-gradient(ellipse 75% 45% at 50% -15%, rgba(20, 184, 166, 0.09), transparent 70%)',
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDraggingOver(true);
        }}
        onDragLeave={(e) => {
          if (e.currentTarget.contains(e.relatedTarget as Node)) return;
          setIsDraggingOver(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setIsDraggingOver(false);
          if (e.dataTransfer.files?.length) {
            handleFilesSelected(e.dataTransfer.files);
          }
        }}
      >
        {/* Loading Progress + Welcome Guide Overlay */}
        <StudioIntroGate
          forceOpen={showWelcomeGuide}
          onCloseForce={() => setShowWelcomeGuide(false)}
        />

        {/* Hidden Multi-File Input */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".raw,.dng,.cr2,.cr3,.nef,.arw,.orf,.rw2,.pef,.srw,.raf,.tif,.tiff,image/*"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              handleFilesSelected(e.target.files);
              e.target.value = '';
            }
          }}
        />

        {/* Astro.Studio Matched 3-Zone Top Bar */}
        <header className="h-14 shrink-0 bg-[#0D1119] border-b border-white/[0.08] px-3 sm:px-5 flex items-center justify-between gap-2 sm:gap-3 z-30">
          {/* Zone 1: Brand Wordmark + Creator Links (GitHub, the.astro.os, Ko-Fi) */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setWorkspaceMode('editor')}
              className="inline-flex items-center gap-2 text-sm sm:text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#141A26] border border-teal-400/35 flex items-center justify-center text-teal-400">
                <BrandMark className="w-4 h-4" />
              </span>
              <span>
                Astro<span className="font-normal text-teal-400">.Upscale</span>
              </span>
            </button>

            <div className="flex items-center gap-0.5 px-1 py-0.5 rounded-xl bg-white/[0.025] border border-white/[0.06]">
              {/* 1. theAstroBruh GitHub */}
              <a
                href="https://github.com/theastrobruh"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="theAstroBruh GitHub"
                title="theAstroBruh on GitHub"
                className="w-7 h-7 sm:w-8 sm:h-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.07] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="w-[14px] h-[14px] sm:w-[15px] sm:h-[15px]"
                  aria-hidden="true"
                >
                  <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
                </svg>
              </a>

              {/* 2. the.astro.os - Web OS created by theAstroBruh */}
              <a
                href="https://theastrobruh.github.io/the.astro.os/"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="the.astro.os — Web OS created by theAstroBruh"
                title="the.astro.os — Web OS by theAstroBruh"
                className="w-7 h-7 sm:w-8 sm:h-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-teal-300 hover:bg-teal-400/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="w-[14px] h-[14px] sm:w-[15px] sm:h-[15px]"
                  aria-hidden="true"
                >
                  <rect x="3" y="4" width="18" height="15" rx="2.5" />
                  <path d="M3 8.5h18" />
                  <circle cx="6.25" cy="6.25" r="0.6" fill="currentColor" stroke="none" />
                  <circle cx="8.75" cy="6.25" r="0.6" fill="currentColor" stroke="none" />
                  <path
                    d="M12 11.5l.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8.8-1.9z"
                    fill="currentColor"
                    stroke="none"
                  />
                </svg>
              </a>

              {/* 3. Ko-Fi Animated Heart / Coffee Cup */}
              <a
                href="https://ko-fi.com/theastrobruh"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Support theAstroBruh on Ko-fi"
                title="Support on Ko-fi"
                className="group w-7 h-7 sm:w-8 sm:h-8 inline-flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-[#FF5E5B]/15 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5E5B]"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  className="w-[15px] h-[15px] sm:w-[16px] sm:h-[16px]"
                  aria-hidden="true"
                >
                  <path
                    d="M4.5 8.5h11.5v5.25a4.75 4.75 0 0 1-4.75 4.75H9.25A4.75 4.75 0 0 1 4.5 13.75V8.5Z"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M16 9.5h1.75a2.25 2.25 0 0 1 0 4.5H16"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                  />
                  <path
                    d="M10.25 15.1s-2.55-1.55-2.55-3.15a1.42 1.42 0 0 1 2.55-.86 1.42 1.42 0 0 1 2.55.86c0 1.6-2.55 3.15-2.55 3.15Z"
                    fill="#FF5E5B"
                    className="animate-kofi-heart"
                  />
                </svg>
              </a>
            </div>
          </div>

          {/* Zone 2: Desktop Single-Line Tabs */}
          <nav className="hidden md:flex items-center h-full gap-0.5 lg:gap-1">
            {desktopNavItems.map(({ id, label, icon: Icon }) => {
              const isActive =
                id === 'batch'
                  ? workspaceMode === 'batch'
                  : workspaceMode === 'editor' && activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    if (id === 'batch') {
                      setWorkspaceMode('batch');
                      setMobileSheetOpen(false);
                    } else {
                      switchDesktopTab(id);
                    }
                  }}
                  className={`relative h-full inline-flex items-center gap-1.5 lg:gap-2 px-2.5 lg:px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-teal-400' : ''}`} />
                  <span>
                    {label}
                    {id === 'batch' && items.length > 0 ? ` (${items.length})` : ''}
                  </span>
                  {id === 'watermark' && watermark.enabled && (
                    <span className="w-1.5 h-1.5 rounded-full bg-teal-400" aria-hidden="true" />
                  )}
                  {isActive && (
                    <span className="absolute bottom-0 left-2.5 right-2.5 h-0.5 bg-teal-400 rounded-t" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            {workspaceMode === 'batch' ? (
              <button
                type="button"
                onClick={() => setWorkspaceMode('editor')}
                className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-lg bg-[#171E2C] hover:bg-[#1F283A] border border-white/[0.1] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Single Photo
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIsExportModalOpen(true)}
                disabled={!activeItem}
                className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-lg bg-gradient-to-r from-teal-400 to-teal-500 hover:brightness-110 disabled:opacity-45 text-xs font-semibold text-slate-950 shadow-sm shadow-teal-500/20 transition whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export</span>
              </button>
            )}
          </div>
        </header>

        {/* Main Viewport-Locked Studio Body */}
        <main className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {workspaceMode === 'batch' ? (
            <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5 studio-scroll">
              <div className="max-w-7xl mx-auto pb-6">
                <BatchQueuePanel
                  items={items}
                  activeId={activeItem?.id ?? null}
                  settings={settings}
                  activePreset={activePreset}
                  backend={backend}
                  maxTextureSize={capabilities.maxTextureSize}
                  isBatchRunning={isBatchRunning}
                  watermarkEnabled={watermark.enabled}
                  watermarkSummary={watermarkSummary}
                  onSelectItem={(id) => {
                    setActiveId(id);
                    setWorkspaceMode('editor');
                  }}
                  onRemoveItem={handleRemoveItem}
                  onAddFiles={() => fileInputRef.current?.click()}
                  onProcessAll={handleProcessBatchAll}
                  onProcessOne={(id) => processSingleItem(id, activePreset, false)}
                  onDownloadItem={(item) => {
                    if (!item.outputBlob) return;
                    const outName = buildOutputFilename(
                      item.name,
                      activePreset,
                      item.outputFormatLabel
                    );
                    triggerDownloadBlob(item.outputBlob, outName);
                  }}
                  onDownloadZip={handleDownloadZip}
                  onClearCompleted={() =>
                    setItems((prev) =>
                      prev.map((it) => ({
                        ...it,
                        status: 'ready',
                        progress: 0,
                        outputBlob: undefined,
                        renderTimeMs: undefined,
                      }))
                    )
                  }
                />
              </div>
            </div>
          ) : (
            <>
              {/* Desktop Left Queue & EXIF Sidebar */}
              <aside className="hidden lg:flex w-[240px] xl:w-[260px] shrink-0 bg-[#0D1119] border-r border-white/[0.08] flex-col overflow-hidden">
                <div className="p-3 border-b border-white/[0.08] shrink-0">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full h-10 rounded-xl bg-[#141C2B] hover:bg-[#1B263B] border border-teal-400/30 text-xs font-semibold text-teal-200 flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <FolderPlus className="w-4 h-4 text-teal-400" />
                    <span>Import RAW / Photos</span>
                  </button>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2 studio-scroll">
                  <div className="flex items-center justify-between px-1 pb-0.5">
                    <span className="text-[11px] font-semibold text-slate-400">Media Queue</span>
                    <span className="text-[11px] font-mono tabular-nums text-slate-400">
                      {items.length}
                    </span>
                  </div>

                  {isLoadingSamples ? (
                    <div className="space-y-2">
                      {[0, 1, 2].map((n) => (
                        <div key={n} className="h-20 rounded-xl bg-[#131926] animate-pulse" />
                      ))}
                    </div>
                  ) : (
                    items.map((item) => {
                      const selected = item.id === activeItem?.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setActiveId(item.id)}
                          className={`w-full rounded-xl border p-2 text-left transition cursor-pointer ${
                            selected
                              ? 'border-teal-400/65 bg-teal-400/10'
                              : 'border-white/[0.06] bg-[#111622] hover:border-white/20'
                          }`}
                        >
                          <div className="aspect-[16/10] w-full overflow-hidden rounded-lg bg-[#080B10]">
                            <img
                              src={item.srcUrl}
                              alt={item.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="mt-1.5 text-xs font-medium text-slate-100 truncate">
                            {item.name}
                          </div>
                          <div className="text-[10px] font-mono tabular-nums text-slate-400">
                            {item.width}×{item.height} · {item.metadata.formatLabel}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Bottom Offline & Hardware Footer inside Sidebar */}
                <div className="p-3 border-t border-white/[0.08] bg-[#0B0F17] space-y-2 shrink-0">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>Compute</span>
                    <span className="font-mono text-teal-300 uppercase">{backend}</span>
                  </div>
                  <PWAInstallButton compact />
                </div>
              </aside>

              {/* Mobile & Tablet (< lg) Compact Filmstrip Bar */}
              <div className="lg:hidden shrink-0 bg-[#0B0F17] border-b border-white/[0.08] px-3 py-2 flex items-center gap-2 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="shrink-0 min-h-[44px] px-3 rounded-xl border border-dashed border-teal-400/40 bg-teal-400/10 text-teal-200 text-xs font-semibold flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add</span>
                </button>
                {items.map((item) => {
                  const selected = item.id === activeItem?.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveId(item.id)}
                      className={`shrink-0 min-h-[44px] rounded-xl border p-1 pr-2.5 flex items-center gap-2 transition ${
                        selected
                          ? 'border-teal-400/65 bg-teal-400/12'
                          : 'border-white/[0.08] bg-[#111622]'
                      }`}
                    >
                      <img
                        src={item.srcUrl}
                        alt={item.name}
                        referrerPolicy="no-referrer"
                        className="w-9 h-8 rounded-lg object-cover"
                      />
                      <div className="text-left max-w-[92px]">
                        <div className="text-[11px] font-medium text-white truncate">
                          {item.name}
                        </div>
                        <div className="text-[10px] font-mono text-slate-400">
                          {item.width}×{item.height}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Center Full-Height Photo Stage */}
              <section className="flex-1 min-w-0 min-h-0 p-2.5 sm:p-4 flex flex-col overflow-hidden">
                <ComparisonViewport
                  item={activeItem}
                  settings={settings}
                  backend={backend}
                  maxTextureSize={capabilities.maxTextureSize}
                  watermark={watermark}
                  loadedLogoImg={loadedLogoImg}
                  onAddFilesClick={() => fileInputRef.current?.click()}
                />
              </section>

              {/* Desktop Right Inspector (Astro.Studio Layout) */}
              <aside className="hidden lg:flex w-[340px] xl:w-[370px] shrink-0 bg-[#10141D] border-l border-white/[0.08] flex-col overflow-hidden">
                <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
                  <div className="min-w-0">
                    <h2 className="text-xs font-semibold text-white tracking-tight">
                      {TOOL_META[activeTab].title}
                    </h2>
                    <p className="text-[11px] text-slate-400 truncate mt-0.5">
                      {TOOL_META[activeTab].subtitle}
                    </p>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-teal-300 shrink-0">
                    {activeTargetDims
                      ? `${activeTargetDims.width}×${activeTargetDims.height}`
                      : '4K UHD'}
                  </span>
                </div>

                {(activeTab === 'enhance' || activeTab === 'tone') && renderQuickDetailBar()}

                <div className="flex-1 min-h-0 overflow-y-auto p-4 studio-scroll">
                  {renderInspectorBody()}
                </div>
              </aside>

              {/* Mobile & Tablet (< lg): Thumb-Zone Contextual Quick Bar */}
              <div className="lg:hidden shrink-0 bg-[#10141D] border-t border-white/[0.08] px-3 py-2 flex items-center gap-3">
                {activeTab === 'watermark' ? (
                  <div className="flex-1 min-w-0 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[10px] font-medium text-slate-400">Watermark</p>
                      <p className="text-xs font-mono text-white truncate">
                        {watermark.enabled
                          ? `${watermarkSummary} · ${watermark.opacity}%`
                          : 'Disabled'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setWatermark((prev) => ({ ...prev, enabled: !prev.enabled }))
                      }
                      className={`px-3 h-8 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer shrink-0 ${
                        watermark.enabled
                          ? 'bg-teal-400 text-slate-950'
                          : 'bg-[#171E2C] text-slate-300 border border-white/[0.08]'
                      }`}
                    >
                      {watermark.enabled ? 'On' : 'Enable'}
                    </button>
                  </div>
                ) : activeTab === 'presets' || activeTab === 'engine' ? (
                  <div className="flex-1 min-w-0">
                    <p className="text-[10px] font-medium text-slate-400">Output Target</p>
                    <p className="text-xs font-mono tabular-nums text-white truncate">
                      {activeTargetDims
                        ? `${activeTargetDims.width} × ${activeTargetDims.height}`
                        : '4K UHD'}{' '}
                      · {activePreset.format.replace('image/', '').toUpperCase()} ·{' '}
                      {backend.toUpperCase()}
                    </p>
                  </div>
                ) : (
                  <div className="flex-1 min-w-0 flex items-center gap-2.5">
                    <span className="text-[11px] font-medium text-slate-300 shrink-0">
                      Detail
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={settings.detailRecovery}
                      aria-label="Detail Recovery"
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          detailRecovery: parseInt(e.target.value, 10),
                        }))
                      }
                      style={{
                        background: `linear-gradient(to right, #2DD4BF 0%, #14B8A6 ${settings.detailRecovery}%, #1A2436 ${settings.detailRecovery}%, #1A2436 100%)`,
                      }}
                      className="studio-slider flex-1"
                    />
                    <span className="text-[11px] font-mono tabular-nums text-teal-300 w-9 text-right shrink-0">
                      {settings.detailRecovery}%
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setMobileSheetOpen(true)}
                  className="inline-flex items-center gap-1 px-3 h-10 rounded-xl bg-teal-400/15 hover:bg-teal-400/25 border border-teal-400/40 text-xs font-semibold text-teal-200 whitespace-nowrap shrink-0 cursor-pointer active:scale-95 transition-transform"
                >
                  <span>{TOOL_META[activeTab].title}</span>
                  <ChevronUp className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          )}
        </main>

        {/* Mobile Bottom 5-Tab Bar (< md) Matching Astro.Studio */}
        <nav
          aria-label="Mobile workspace tabs"
          className="md:hidden shrink-0 h-[58px] bg-[#0D1119] border-t border-white/[0.08] grid grid-cols-5 z-30 pb-safe"
        >
          {mobileNavItems.map(({ id, mobileLabel, icon: Icon }) => {
            const isActive =
              id === 'batch'
                ? workspaceMode === 'batch'
                : workspaceMode === 'editor' && activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  if (id === 'batch') {
                    setWorkspaceMode('batch');
                    setMobileSheetOpen(false);
                  } else {
                    switchMobileTab(id);
                  }
                }}
                className={`relative flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  isActive ? 'text-teal-300' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {isActive && (
                  <span className="absolute top-0 left-4 right-4 h-0.5 bg-teal-400 rounded-b" />
                )}
                <div className="relative">
                  <Icon className="w-[18px] h-[18px]" />
                  {id === 'watermark' && watermark.enabled && (
                    <span
                      className="absolute -top-0.5 -right-1 w-1.5 h-1.5 rounded-full bg-teal-400"
                      aria-hidden="true"
                    />
                  )}
                </div>
                <span className="text-[10px] font-semibold leading-none">{mobileLabel}</span>
              </button>
            );
          })}
        </nav>

        {/* Mobile & Tablet Slide-Up Inspector Bottom Sheet (< lg) */}
        <AnimatePresence>
          {mobileSheetOpen && workspaceMode === 'editor' && (
            <div className="lg:hidden fixed inset-0 z-40 flex flex-col justify-end">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setMobileSheetOpen(false)}
                className="absolute inset-0 bg-black/65 backdrop-blur-[2px]"
              />
              <motion.div
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%' }}
                transition={{ type: 'spring', damping: 32, stiffness: 360 }}
                className="relative z-10 h-[72dvh] max-h-[640px] rounded-t-3xl bg-[#10141D] border-t border-white/[0.12] shadow-2xl flex flex-col overflow-hidden"
              >
                <div className="pt-2.5 pb-1 flex justify-center shrink-0">
                  <div className="w-10 h-1 rounded-full bg-white/20" />
                </div>
                <div className="px-4 py-2 border-b border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      {TOOL_META[activeTab].title}
                    </h3>
                    <p className="text-[11px] text-slate-400">{TOOL_META[activeTab].subtitle}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileSheetOpen(false)}
                    className="inline-flex items-center gap-1 px-3 h-9 rounded-xl bg-teal-400 text-slate-950 text-xs font-semibold cursor-pointer"
                  >
                    <span>Done</span>
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                {(activeTab === 'enhance' || activeTab === 'tone') && renderQuickDetailBar(true)}
                <div className="flex-1 min-h-0 overflow-y-auto p-4 pb-8 studio-scroll">
                  {renderInspectorBody()}
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Export Modal */}
        <ExportModal
          isOpen={isExportModalOpen}
          item={activeItem}
          settings={settings}
          presets={allPresets}
          activePreset={activePreset}
          backend={backend}
          maxTextureSize={capabilities.maxTextureSize}
          isExporting={isExportingSingle}
          watermarkEnabled={watermark.enabled}
          watermarkSummary={watermarkSummary}
          onClose={() => setIsExportModalOpen(false)}
          onSelectPreset={handleSelectPreset}
          onExport={handleExportActive}
        />

        {/* Drag & Drop Window Overlay */}
        <AnimatePresence>
          {isDraggingOver && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-[#070A10]/85 backdrop-blur-md flex items-center justify-center p-6 pointer-events-none"
            >
              <div className="max-w-md w-full rounded-3xl border-2 border-dashed border-teal-400/70 bg-[#0D1422] p-10 text-center">
                <div className="w-14 h-14 rounded-2xl bg-teal-400/15 text-teal-300 mx-auto flex items-center justify-center mb-4">
                  <Upload className="w-7 h-7" />
                </div>
                <h2 className="text-xl font-semibold text-white">Drop Photos to Upscale</h2>
                <p className="mt-2 text-sm text-slate-300">
                  RAW (DNG, CR2, NEF, ARW, TIFF) and PNG / JPEG / WebP files load directly into your offline queue.
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Offline Indicator */}
        {!isOnline && (
          <div className="fixed bottom-20 md:bottom-4 left-4 z-40 flex items-center gap-2 rounded-xl border border-amber-400/35 bg-[#19150A]/95 px-3 py-2 text-xs font-medium text-amber-200 shadow-lg">
            <WifiOff className="w-3.5 h-3.5 text-amber-400" />
            <span>Offline Mode — Local GPU &amp; presets active</span>
          </div>
        )}

        {/* Toast Notification */}
        <AnimatePresence>
          {toastMessage && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              transition={{ duration: 0.16 }}
              className={`fixed bottom-20 md:bottom-5 right-4 z-50 max-w-sm rounded-xl border px-4 py-3 text-xs font-medium shadow-2xl flex items-center gap-2.5 ${
                toastMessage.tone === 'error'
                  ? 'border-rose-400/40 bg-[#1F0B14] text-rose-200'
                  : 'border-teal-400/35 bg-[#0B1524]/95 text-slate-100'
              }`}
            >
              <FileImage className="w-4 h-4 text-teal-300 shrink-0" />
              <span>{toastMessage.text}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
