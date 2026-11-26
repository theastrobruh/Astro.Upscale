import React, { useEffect, useRef, useState } from 'react';
import {
  Columns2,
  Eye,
  Maximize2,
  MoveHorizontal,
  RotateCcw,
  Sparkles,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { WebGL2UpscaleRenderer } from '../engine/gpuUpscaler';
import { drawWatermark } from '../engine/watermarkRenderer';
import type { BatchItem, EnhancementSettings, GpuBackend, WatermarkConfig } from '../types/upscaler';
import { computeTargetDimensions } from '../types/upscaler';

interface ComparisonViewportProps {
  item: BatchItem | null;
  settings: EnhancementSettings;
  backend: GpuBackend;
  maxTextureSize: number;
  watermark?: WatermarkConfig;
  loadedLogoImg?: HTMLImageElement | null;
  onAddFilesClick: () => void;
  compactMobile?: boolean;
}

export const ComparisonViewport: React.FC<ComparisonViewportProps> = ({
  item,
  settings,
  backend,
  maxTextureSize,
  watermark,
  loadedLogoImg,
  onAddFilesClick,
  compactMobile = false,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const watermarkCanvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<WebGL2UpscaleRenderer | null>(null);
  const fallback2dRef = useRef<boolean>(false);
  const [fontsTick, setFontsTick] = useState(0);

  const [splitX, setSplitX] = useState(0.5);
  const [compareMode, setCompareMode] = useState<0 | 1 | 2>(0); // 0=split, 1=enhanced, 2=original
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [canvasCssSize, setCanvasCssSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [lastFrameMs, setLastFrameMs] = useState<number>(0);
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<{ x: number; y: number; panX: number; panY: number }>({
    x: 0,
    y: 0,
    panX: 0,
    panY: 0,
  });

  const hasItem = Boolean(item);

  // Reset pan/zoom when switching active image
  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [item?.id]);

  // Initialize WebGL2 renderer whenever the canvas mounts (e.g., once item becomes non-null)
  useEffect(() => {
    if (!hasItem) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    fallback2dRef.current = false;
    try {
      const renderer = new WebGL2UpscaleRenderer(canvas);
      rendererRef.current = renderer;
      return () => {
        renderer.dispose();
        rendererRef.current = null;
      };
    } catch {
      rendererRef.current = null;
      fallback2dRef.current = true;
    }
  }, [hasItem]);

  // Render preview whenever item, settings, splitX, compareMode, zoom, or container size changes
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas || !item) return;

    let rafId = 0;

    const draw = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;

      // Leave small comfortable padding inside viewport
      const availW = Math.max(40, rect.width - 16);
      const availH = Math.max(40, rect.height - 16);

      const imgAspect = item.width / item.height;
      const boxAspect = availW / availH;

      let drawW = availW;
      let drawH = availH;
      if (imgAspect > boxAspect) {
        drawH = availW / imgAspect;
      } else {
        drawW = availH * imgAspect;
      }

      const cssW = Math.max(1, Math.round(drawW));
      const cssH = Math.max(1, Math.round(drawH));
      setCanvasCssSize((prev) => (prev.w === cssW && prev.h === cssH ? prev : { w: cssW, h: cssH }));

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pixelW = Math.max(1, Math.round(cssW * dpr));
      const pixelH = Math.max(1, Math.round(cssH * dpr));

      const renderer = rendererRef.current;
      if (renderer && !fallback2dRef.current) {
        try {
          renderer.setSourceBitmap(item.bitmap);
          const elapsed = renderer.render({
            width: pixelW,
            height: pixelH,
            srcWidth: item.width,
            srcHeight: item.height,
            settings,
            splitX,
            compareMode,
            zoom,
            panX: pan.x,
            panY: pan.y,
          });
          setLastFrameMs(elapsed);
          return;
        } catch {
          fallback2dRef.current = true;
        }
      }

      // Clean 2D Canvas fallback if WebGL2 is unavailable
      const t0 = performance.now();
      if (canvas.width !== pixelW || canvas.height !== pixelH) {
        canvas.width = pixelW;
        canvas.height = pixelH;
      }
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.save();
        ctx.clearRect(0, 0, pixelW, pixelH);
        ctx.translate(pixelW / 2 + pan.x * pixelW * zoom, pixelH / 2 - pan.y * pixelH * zoom);
        ctx.scale(zoom, zoom);
        ctx.drawImage(item.bitmap, -pixelW / 2, -pixelH / 2, pixelW, pixelH);
        ctx.restore();

        if (compareMode !== 2) {
          const splitPx = compareMode === 1 ? 0 : Math.round(pixelW * splitX);
          ctx.save();
          ctx.beginPath();
          ctx.rect(splitPx, 0, pixelW - splitPx, pixelH);
          ctx.clip();
          const bright = Math.pow(2, settings.exposure) * 100;
          const contrast = 100 + settings.clarity * 0.25 + settings.detailRecovery * 0.15;
          const sat = 100 + settings.vibrance;
          ctx.filter = `brightness(${bright.toFixed(0)}%) contrast(${contrast.toFixed(0)}%) saturate(${sat.toFixed(0)}%)`;
          ctx.translate(pixelW / 2 + pan.x * pixelW * zoom, pixelH / 2 - pan.y * pixelH * zoom);
          ctx.scale(zoom, zoom);
          ctx.drawImage(item.bitmap, -pixelW / 2, -pixelH / 2, pixelW, pixelH);
          ctx.restore();
        }
        setLastFrameMs(performance.now() - t0);
      }
    };

    rafId = requestAnimationFrame(draw);

    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(draw);
    });
    observer.observe(container);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [item, settings, splitX, compareMode, zoom, pan]);

  // Trigger watermark redraw once Google Fonts finish loading
  useEffect(() => {
    let active = true;
    if (watermark?.enabled && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (active) setFontsTick((t) => t + 1);
      });
    }
    return () => {
      active = false;
    };
  }, [watermark?.enabled, watermark?.fontFamily]);

  // Synced transparent 2D overlay canvas for real-time watermark preview
  useEffect(() => {
    const wmCanvas = watermarkCanvasRef.current;
    if (!wmCanvas || !item || canvasCssSize.w <= 0 || canvasCssSize.h <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelW = Math.max(1, Math.round(canvasCssSize.w * dpr));
    const pixelH = Math.max(1, Math.round(canvasCssSize.h * dpr));

    if (wmCanvas.width !== pixelW || wmCanvas.height !== pixelH) {
      wmCanvas.width = pixelW;
      wmCanvas.height = pixelH;
    }

    const ctx = wmCanvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, pixelW, pixelH);

    // Hide watermark on Original-only view or when disabled
    if (!watermark?.enabled || compareMode === 2) return;

    ctx.save();
    if (compareMode === 0) {
      const splitPx = Math.round(pixelW * splitX);
      ctx.beginPath();
      ctx.rect(splitPx, 0, pixelW - splitPx, pixelH);
      ctx.clip();
    }

    // Match WebGL2 zoom & pan transform
    ctx.translate(pixelW / 2 + pan.x * pixelW * zoom, pixelH / 2 - pan.y * pixelH * zoom);
    ctx.scale(zoom, zoom);
    ctx.translate(-pixelW / 2, -pixelH / 2);

    drawWatermark(ctx, pixelW, pixelH, watermark, loadedLogoImg);
    ctx.restore();
  }, [item, watermark, loadedLogoImg, splitX, compareMode, zoom, pan, canvasCssSize, fontsTick]);

  const handlePointerDownCanvas = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!item) return;
    const target = e.target as HTMLElement;
    if (target.dataset.splitHandle === 'true') {
      setIsDraggingSplit(true);
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (zoom > 1) {
      setIsPanning(true);
      panStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        panX: pan.x,
        panY: pan.y,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
    } else if (compareMode === 0) {
      const canvasEl = canvasRef.current;
      if (canvasEl) {
        const rect = canvasEl.getBoundingClientRect();
        if (rect.width > 0) {
          const nextSplit = Math.max(0.03, Math.min(0.97, (e.clientX - rect.left) / rect.width));
          setSplitX(nextSplit);
          setIsDraggingSplit(true);
          e.currentTarget.setPointerCapture(e.pointerId);
        }
      }
    }
  };

  const handlePointerMoveCanvas = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDraggingSplit) {
      const canvasEl = canvasRef.current;
      if (!canvasEl) return;
      const rect = canvasEl.getBoundingClientRect();
      if (rect.width > 0) {
        const nextSplit = Math.max(0.03, Math.min(0.97, (e.clientX - rect.left) / rect.width));
        setSplitX(nextSplit);
      }
    } else if (isPanning && zoom > 1) {
      const canvasEl = canvasRef.current;
      if (!canvasEl) return;
      const rect = canvasEl.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const dx = (e.clientX - panStartRef.current.x) / (rect.width * zoom);
        const dy = (e.clientY - panStartRef.current.y) / (rect.height * zoom);
        const maxPan = (zoom - 1) / (2 * zoom);
        setPan({
          x: Math.max(-maxPan, Math.min(maxPan, panStartRef.current.panX + dx)),
          y: Math.max(-maxPan, Math.min(maxPan, panStartRef.current.panY - dy)),
        });
      }
    }
  };

  const handlePointerUpCanvas = (e: React.PointerEvent<HTMLDivElement>) => {
    setIsDraggingSplit(false);
    setIsPanning(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!item) return;
    const delta = e.deltaY < 0 ? 0.35 : -0.35;
    setZoom((z) => {
      const next = Math.max(1, Math.min(4, Number((z + delta).toFixed(2))));
      if (next === 1) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  if (!item) {
    return (
      <div className="flex flex-col items-center justify-center h-full min-h-[320px] rounded-2xl border border-[#1B3355] bg-[#081426]/80 p-8 text-center">
        <div className="w-14 h-14 rounded-2xl bg-teal-400/10 border border-teal-400/25 flex items-center justify-center text-teal-300 mb-4">
          <Upload className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-semibold text-slate-100">Drop RAW or High-Res Photos</h2>
        <p className="mt-2 max-w-md text-sm text-slate-400">
          Supports DNG, CR2, NEF, ARW, TIFF, PNG, JPEG, and WebP locally on your GPU with zero cloud uploads.
        </p>
        <button
          type="button"
          onClick={onAddFilesClick}
          className="mt-5 min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-teal-400 to-teal-500 text-slate-950 font-semibold text-sm hover:brightness-110 transition whitespace-nowrap"
        >
          Select Images
        </button>
      </div>
    );
  }

  const targetDims = computeTargetDimensions(
    item.width,
    item.height,
    settings.scaleMode,
    maxTextureSize
  );
  const scaleFactor = (targetDims.width / item.width).toFixed(1);

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* Clean unboxed top readout & zoom controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 shrink-0">
        <div className="flex items-center gap-2 text-xs text-slate-300 font-mono tabular-nums min-w-0">
          <span className="truncate max-w-[130px] sm:max-w-[200px] font-sans font-medium text-white">
            {item.name}
          </span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span className="whitespace-nowrap text-slate-400">
            {item.width}×{item.height}
          </span>
          <span aria-hidden="true" className="text-teal-400">
            →
          </span>
          <span className="whitespace-nowrap text-teal-300 font-medium">
            {targetDims.width}×{targetDims.height} ({scaleFactor}×)
          </span>
          {!compactMobile && (
            <>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span className="whitespace-nowrap text-slate-400">
                {backend.toUpperCase()} {lastFrameMs.toFixed(1)} ms
              </span>
            </>
          )}
        </div>

        {/* Compare & Zoom Segmented Controls */}
        <div className="flex items-center gap-1.5">
          <div className="flex items-center rounded-lg border border-white/[0.08] bg-[#10141D] p-0.5">
            <button
              type="button"
              onClick={() => setCompareMode(0)}
              className={`flex items-center gap-1.5 px-2.5 py-1 min-h-[32px] text-xs font-medium rounded-md transition whitespace-nowrap shrink-0 cursor-pointer ${
                compareMode === 0
                  ? 'bg-teal-400/15 text-teal-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title="Split Before / After"
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span>Split</span>
            </button>
            <button
              type="button"
              onClick={() => setCompareMode(1)}
              className={`flex items-center gap-1.5 px-2.5 py-1 min-h-[32px] text-xs font-medium rounded-md transition whitespace-nowrap shrink-0 cursor-pointer ${
                compareMode === 1
                  ? 'bg-teal-400/15 text-teal-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title="Enhanced 4K View"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>4K</span>
            </button>
            <button
              type="button"
              onClick={() => setCompareMode(2)}
              className={`flex items-center gap-1.5 px-2.5 py-1 min-h-[32px] text-xs font-medium rounded-md transition whitespace-nowrap shrink-0 cursor-pointer ${
                compareMode === 2
                  ? 'bg-teal-400/15 text-teal-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title="Original Source"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Orig</span>
            </button>
          </div>

          <div className="flex items-center rounded-lg border border-white/[0.08] bg-[#10141D] p-0.5">
            <button
              type="button"
              onClick={() =>
                setZoom((z) => {
                  const next = Math.max(1, Number((z - 0.5).toFixed(1)));
                  if (next === 1) setPan({ x: 0, y: 0 });
                  return next;
                })
              }
              aria-label="Zoom out"
              className="p-1.5 min-w-[32px] min-h-[32px] flex items-center justify-center text-slate-400 hover:text-white rounded-md cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setZoom((z) => (z === 1 ? 2 : z === 2 ? 4 : 1));
                if (zoom >= 4) setPan({ x: 0, y: 0 });
              }}
              className="px-2 min-h-[32px] text-xs font-mono tabular-nums text-slate-200 hover:text-teal-300 whitespace-nowrap cursor-pointer"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(4, Number((z + 0.5).toFixed(1))))}
              aria-label="Zoom in"
              className="p-1.5 min-w-[32px] min-h-[32px] flex items-center justify-center text-slate-400 hover:text-white rounded-md cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            {zoom > 1 && (
              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
                aria-label="Reset zoom"
                className="p-1.5 min-w-[32px] min-h-[32px] flex items-center justify-center text-slate-400 hover:text-teal-300 rounded-md cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Interactive GPU Comparison Canvas */}
      <div
        ref={containerRef}
        onPointerDown={handlePointerDownCanvas}
        onPointerMove={handlePointerMoveCanvas}
        onPointerUp={handlePointerUpCanvas}
        onWheel={handleWheel}
        className={`relative flex-1 min-h-[200px] rounded-xl border border-white/[0.08] checker-canvas overflow-hidden flex items-center justify-center select-none touch-none ${
          zoom > 1 ? 'cursor-grab active:cursor-grabbing' : compareMode === 0 ? 'cursor-ew-resize' : 'cursor-default'
        }`}
      >
        <div
          className="relative flex items-center justify-center"
          style={
            canvasCssSize.w > 0 && canvasCssSize.h > 0
              ? { width: `${canvasCssSize.w}px`, height: `${canvasCssSize.h}px` }
              : undefined
          }
        >
          <canvas
            ref={canvasRef}
            className="block rounded-lg shadow-2xl"
            style={
              canvasCssSize.w > 0 && canvasCssSize.h > 0
                ? { width: `${canvasCssSize.w}px`, height: `${canvasCssSize.h}px` }
                : { width: '100%', height: '100%' }
            }
          />
          <canvas
            ref={watermarkCanvasRef}
            className="pointer-events-none absolute inset-0 rounded-lg"
            style={
              canvasCssSize.w > 0 && canvasCssSize.h > 0
                ? { width: `${canvasCssSize.w}px`, height: `${canvasCssSize.h}px` }
                : { width: '100%', height: '100%' }
            }
          />

          {/* Before / After Split Line & Accessible Handle */}
          {compareMode === 0 && (
            <div
              className="pointer-events-none absolute inset-y-0"
              style={{ left: `${splitX * 100}%` }}
            >
              <div className="h-full w-px bg-teal-300/90 shadow-[0_0_12px_rgba(45,212,191,0.8)]" />
              <div
                data-split-handle="true"
                role="slider"
                aria-label="Before and after split comparison"
                aria-valuemin={3}
                aria-valuemax={97}
                aria-valuenow={Math.round(splitX * 100)}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowLeft') setSplitX((x) => Math.max(0.03, x - 0.04));
                  if (e.key === 'ArrowRight') setSplitX((x) => Math.min(0.97, x + 0.04));
                }}
                className="pointer-events-auto absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 rounded-full border border-teal-300/70 bg-[#071224]/90 backdrop-blur-md flex items-center justify-center text-teal-300 shadow-lg cursor-ew-resize focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300"
              >
                <MoveHorizontal className="w-4 h-4 pointer-events-none" />
              </div>
            </div>
          )}

          {/* Subtle Left / Right Canvas Labels */}
          {compareMode === 0 && (
            <>
              <div className="pointer-events-none absolute top-3 left-3 text-[11px] font-medium tracking-wide text-slate-200 bg-[#060E1C]/75 backdrop-blur-sm px-2.5 py-1 rounded-md border border-white/10">
                Original
              </div>
              <div className="pointer-events-none absolute top-3 right-3 text-[11px] font-medium tracking-wide text-teal-200 bg-[#060E1C]/75 backdrop-blur-sm px-2.5 py-1 rounded-md border border-teal-400/25">
                Upscaled {scaleFactor}×
              </div>
            </>
          )}
        </div>
      </div>

      {/* Camera / EXIF clean unboxed footer */}
      {(item.metadata.cameraModel || item.metadata.iso || item.metadata.isRaw) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-2 text-xs text-slate-400 font-mono tabular-nums">
          <span className="text-teal-300 font-sans font-medium">{item.metadata.formatLabel}</span>
          {item.metadata.bitDepth && (
            <>
              <span aria-hidden="true">·</span>
              <span>{item.metadata.bitDepth}-bit pipeline</span>
            </>
          )}
          {item.metadata.cameraModel && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-sans">
                {[item.metadata.cameraMake, item.metadata.cameraModel].filter(Boolean).join(' ')}
              </span>
            </>
          )}
          {item.metadata.iso && (
            <>
              <span aria-hidden="true">·</span>
              <span>ISO {item.metadata.iso}</span>
            </>
          )}
          {item.metadata.aperture && (
            <>
              <span aria-hidden="true">·</span>
              <span>{item.metadata.aperture}</span>
            </>
          )}
          {item.metadata.shutter && (
            <>
              <span aria-hidden="true">·</span>
              <span>{item.metadata.shutter}</span>
            </>
          )}
          {zoom === 1 && (
            <span className="ml-auto hidden sm:inline-flex items-center gap-1 text-slate-500 font-sans">
              <Maximize2 className="w-3 h-3" /> Scroll or tap 200% to inspect pixel texture
            </span>
          )}
        </div>
      )}
    </div>
  );
};
