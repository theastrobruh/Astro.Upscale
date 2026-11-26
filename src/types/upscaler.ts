export type GpuBackend = 'webgpu' | 'webgl2' | 'cpu';

export type ScaleMode = '2x' | '3x' | '4x' | 'uhd4k' | 'dci4k';

export type EnhancementProfile =
  | 'detail_ultra'
  | 'editorial_skin'
  | 'photo_natural'
  | 'crisp_arch'
  | 'soft_portrait';

export type ExportFormat = 'image/png' | 'image/webp' | 'image/jpeg' | 'image/avif';

export interface EnhancementSettings {
  scaleMode: ScaleMode;
  profile: EnhancementProfile;
  detailRecovery: number; // 0 - 100
  noiseReduction: number; // 0 - 100
  edgeCrispness: number; // 0 - 100
  filmGrain: number; // 0 - 100
  exposure: number; // -1.5 to +1.5 EV
  clarity: number; // 0 - 100
  vibrance: number; // -50 to +50
}

export interface ExportPreset {
  id: string;
  name: string;
  description: string;
  format: ExportFormat;
  quality: number; // 0.5 - 1.0
  scaleMode: ScaleMode;
  suffix: string;
  isCustom?: boolean;
}

export interface BackendCapabilities {
  webgpuAvailable: boolean;
  webgpuAdapterName: string;
  webgl2Available: boolean;
  webgl2Renderer: string;
  maxTextureSize: number;
  cpuThreads: number;
}

export interface DecodedImageMetadata {
  isRaw: boolean;
  formatLabel: string;
  cameraMake?: string;
  cameraModel?: string;
  iso?: number;
  aperture?: string;
  shutter?: string;
  bitDepth?: number;
}

export interface BatchItem {
  id: string;
  name: string;
  fileSizeBytes: number;
  srcUrl: string;
  bitmap: ImageBitmap;
  width: number;
  height: number;
  metadata: DecodedImageMetadata;
  status: 'ready' | 'processing' | 'done' | 'error';
  progress: number;
  errorMessage?: string;
  renderTimeMs?: number;
  outputBlob?: Blob;
  outputUrl?: string;
  outputWidth?: number;
  outputHeight?: number;
  outputFormatLabel?: string;
}

export const DEFAULT_SETTINGS: EnhancementSettings = {
  scaleMode: 'uhd4k',
  profile: 'detail_ultra',
  detailRecovery: 88,
  noiseReduction: 33,
  edgeCrispness: 33,
  filmGrain: 44,
  exposure: 0,
  clarity: 22,
  vibrance: 11,
};

export const PROFILE_PRESETS: Record<
  EnhancementProfile,
  {
    label: string;
    summary: string;
    values: Pick<
      EnhancementSettings,
      'detailRecovery' | 'noiseReduction' | 'edgeCrispness' | 'filmGrain' | 'clarity' | 'vibrance'
    >;
  }
> = {
  detail_ultra: {
    label: 'Detail Ultra',
    summary: 'Maximum texture reconstruction for RAW landscapes & macro',
    values: {
      detailRecovery: 88,
      noiseReduction: 33,
      edgeCrispness: 33,
      filmGrain: 44,
      clarity: 22,
      vibrance: 11,
    },
  },
  editorial_skin: {
    label: 'Editorial Skin',
    summary:
      'Frequency-separated polish for human skin (abdomen, underarms, feet & portrait) that refines tone without plastic smoothing',
    values: {
      detailRecovery: 64,
      noiseReduction: 26,
      edgeCrispness: 46,
      filmGrain: 44,
      clarity: 12,
      vibrance: 8,
    },
  },
  photo_natural: {
    label: 'Photo Natural',
    summary: 'Balanced organic grain preservation and subtle edge lift',
    values: {
      detailRecovery: 54,
      noiseReduction: 24,
      edgeCrispness: 42,
      filmGrain: 44,
      clarity: 16,
      vibrance: 6,
    },
  },
  crisp_arch: {
    label: 'Architecture',
    summary: 'High-acutance geometry edges with clean sky denoising',
    values: {
      detailRecovery: 76,
      noiseReduction: 42,
      edgeCrispness: 78,
      filmGrain: 0,
      clarity: 36,
      vibrance: 8,
    },
  },
  soft_portrait: {
    label: 'Soft Portrait',
    summary: 'Silky high-ISO chroma denoise with fine skin texture',
    values: {
      detailRecovery: 40,
      noiseReduction: 56,
      edgeCrispness: 28,
      filmGrain: 44,
      clarity: 10,
      vibrance: 8,
    },
  },
};

export const BUILTIN_EXPORT_PRESETS: ExportPreset[] = [
  {
    id: 'archival-4k-png',
    name: '4K Archival PNG',
    description: 'Lossless 4K UHD master for print & Astro.Studio editing',
    format: 'image/png',
    quality: 1.0,
    scaleMode: 'uhd4k',
    suffix: '_4K_master',
  },
  {
    id: 'webp-studio-92',
    name: 'WebP Studio 92',
    description: 'High-efficiency web portfolio delivery at 4K resolution',
    format: 'image/webp',
    quality: 0.92,
    scaleMode: 'uhd4k',
    suffix: '_4K_web',
  },
  {
    id: 'print-jpeg-98',
    name: 'Print Master JPEG',
    description: 'Maximum-quality 4× sRGB JPEG for commercial labs',
    format: 'image/jpeg',
    quality: 0.98,
    scaleMode: '4x',
    suffix: '_4x_print',
  },
  {
    id: 'cinema-dci-4k',
    name: 'Cinema 4K DCI',
    description: '4096px wide grading frame in crisp lossless PNG',
    format: 'image/png',
    quality: 1.0,
    scaleMode: 'dci4k',
    suffix: '_DCI4K',
  },
  {
    id: 'avif-compact',
    name: 'AVIF Compact',
    description: 'Ultra-compact HDR-ready format (WebP fallback if unsupported)',
    format: 'image/avif',
    quality: 0.86,
    scaleMode: '2x',
    suffix: '_2x_avif',
  },
];

export function computeTargetDimensions(
  srcWidth: number,
  srcHeight: number,
  scaleMode: ScaleMode,
  maxTextureSize = 8192
): { width: number; height: number } {
  const safeMax = Math.max(2048, Math.min(maxTextureSize, 8192));
  let targetW = srcWidth;
  let targetH = srcHeight;

  if (scaleMode === '2x') {
    targetW = srcWidth * 2;
    targetH = srcHeight * 2;
  } else if (scaleMode === '3x') {
    targetW = srcWidth * 3;
    targetH = srcHeight * 3;
  } else if (scaleMode === '4x') {
    targetW = srcWidth * 4;
    targetH = srcHeight * 4;
  } else if (scaleMode === 'uhd4k') {
    const longEdge = Math.max(srcWidth, srcHeight);
    const factor = Math.max(1.5, 3840 / longEdge);
    targetW = Math.round(srcWidth * factor);
    targetH = Math.round(srcHeight * factor);
  } else if (scaleMode === 'dci4k') {
    const longEdge = Math.max(srcWidth, srcHeight);
    const factor = Math.max(1.5, 4096 / longEdge);
    targetW = Math.round(srcWidth * factor);
    targetH = Math.round(srcHeight * factor);
  }

  const maxDim = Math.max(targetW, targetH);
  if (maxDim > safeMax) {
    const clamp = safeMax / maxDim;
    targetW = Math.round(targetW * clamp);
    targetH = Math.round(targetH * clamp);
  }

  return {
    width: Math.max(1, targetW),
    height: Math.max(1, targetH),
  };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getExtensionForFormat(format: ExportFormat): string {
  switch (format) {
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    case 'image/jpeg':
      return 'jpg';
    case 'image/avif':
      return 'avif';
  }
}

export type WatermarkPosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'mid-left'
  | 'center'
  | 'mid-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export type WatermarkStyleMode = 'text' | 'badge' | 'tiled' | 'logo';

export type WatermarkFontFamily =
  | 'Plus Jakarta Sans'
  | 'Playfair Display'
  | 'Cormorant Garamond'
  | 'Oswald'
  | 'Syne'
  | 'JetBrains Mono'
  | 'Pacifico';

export interface WatermarkConfig {
  enabled: boolean;
  styleMode: WatermarkStyleMode;
  text: string;
  subtext: string;
  fontFamily: WatermarkFontFamily;
  italic: boolean;
  uppercase: boolean;
  color: string;
  badgeColor: string;
  badgeRadius: number; // 0 to 24 px-scaled
  position: WatermarkPosition;
  opacity: number; // 10 to 100
  scale: number; // 1.2 to 8.0 (% of min image dimension)
  letterSpacing: number; // 0 to 10
  rotation: number; // -45 to 45 degrees
  marginPct: number; // 1 to 12 (%)
  shadowEnabled: boolean;
  outlineEnabled: boolean;
  tileDensity: number; // 2 to 5
  logoUrl: string | null;
  logoName: string | null;
}

export const DEFAULT_WATERMARK_CONFIG: WatermarkConfig = {
  enabled: false,
  styleMode: 'text',
  text: 'Astro.Upscale',
  subtext: '4K RAW Studio',
  fontFamily: 'Plus Jakarta Sans',
  italic: false,
  uppercase: false,
  color: '#FFFFFF',
  badgeColor: '#0F172A',
  badgeRadius: 8,
  position: 'bottom-right',
  opacity: 75,
  scale: 2.8,
  letterSpacing: 1,
  rotation: 0,
  marginPct: 4,
  shadowEnabled: true,
  outlineEnabled: false,
  tileDensity: 3,
  logoUrl: null,
  logoName: null,
};

export const WATERMARK_FONTS: { label: string; value: WatermarkFontFamily; preview: string }[] = [
  { label: 'Modern Sans', value: 'Plus Jakarta Sans', preview: 'Clean Studio' },
  { label: 'Editorial Serif', value: 'Playfair Display', preview: 'Magazine' },
  { label: 'Fine Art Serif', value: 'Cormorant Garamond', preview: 'Gallery' },
  { label: 'Condensed Bold', value: 'Oswald', preview: 'Poster' },
  { label: 'Avant Display', value: 'Syne', preview: 'Modernist' },
  { label: 'Film Stamp Mono', value: 'JetBrains Mono', preview: 'RAW EXIF' },
  { label: 'Signature Script', value: 'Pacifico', preview: 'Signature' },
];

export const WATERMARK_PRESETS: { name: string; config: Partial<WatermarkConfig> }[] = [
  {
    name: 'Minimal Handle',
    config: {
      styleMode: 'text',
      fontFamily: 'Plus Jakarta Sans',
      italic: false,
      uppercase: false,
      scale: 2.5,
      opacity: 80,
      letterSpacing: 1,
      position: 'bottom-right',
      shadowEnabled: true,
      outlineEnabled: false,
      rotation: 0,
    },
  },
  {
    name: 'Editorial Serif',
    config: {
      styleMode: 'text',
      fontFamily: 'Playfair Display',
      italic: true,
      uppercase: false,
      scale: 3.4,
      opacity: 85,
      letterSpacing: 2,
      position: 'bottom-center',
      shadowEnabled: true,
      outlineEnabled: false,
      rotation: 0,
    },
  },
  {
    name: '35mm Film Stamp',
    config: {
      styleMode: 'text',
      fontFamily: 'JetBrains Mono',
      italic: false,
      uppercase: true,
      color: '#F59E0B',
      scale: 2.4,
      opacity: 90,
      letterSpacing: 3,
      position: 'bottom-right',
      shadowEnabled: true,
      outlineEnabled: false,
      rotation: 0,
    },
  },
  {
    name: 'Studio Badge',
    config: {
      styleMode: 'badge',
      fontFamily: 'Plus Jakarta Sans',
      italic: false,
      uppercase: true,
      color: '#FFFFFF',
      badgeColor: '#0F172A',
      badgeRadius: 10,
      scale: 2.6,
      opacity: 85,
      letterSpacing: 2,
      position: 'bottom-left',
      shadowEnabled: true,
      outlineEnabled: false,
      rotation: 0,
    },
  },
  {
    name: 'Tiled Guard',
    config: {
      styleMode: 'tiled',
      fontFamily: 'Oswald',
      italic: false,
      uppercase: true,
      color: '#FFFFFF',
      scale: 3.0,
      opacity: 25,
      letterSpacing: 4,
      rotation: -28,
      tileDensity: 3,
      shadowEnabled: false,
      outlineEnabled: false,
    },
  },
];

