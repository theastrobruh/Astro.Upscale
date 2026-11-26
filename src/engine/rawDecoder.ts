import type { DecodedImageMetadata } from '../types/upscaler';

const RAW_EXTENSIONS = new Set([
  'raw',
  'dng',
  'cr2',
  'cr3',
  'nef',
  'arw',
  'orf',
  'rw2',
  'pef',
  'srw',
  'raf',
  'tif',
  'tiff',
]);

function getExtension(filename: string): string {
  const parts = filename.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

function readU16(view: DataView, offset: number, littleEndian: boolean): number {
  if (offset + 2 > view.byteLength) return 0;
  return view.getUint16(offset, littleEndian);
}

function readU32(view: DataView, offset: number, littleEndian: boolean): number {
  if (offset + 4 > view.byteLength) return 0;
  return view.getUint32(offset, littleEndian);
}

function readAscii(bytes: Uint8Array, offset: number, length: number): string {
  if (offset + length > bytes.length) return '';
  let out = '';
  for (let i = 0; i < length; i++) {
    const code = bytes[offset + i];
    if (code === 0) break;
    if (code >= 32 && code <= 126) out += String.fromCharCode(code);
  }
  return out.trim();
}

interface TiffExifInfo {
  make?: string;
  model?: string;
  iso?: number;
  aperture?: string;
  shutter?: string;
  bitDepth?: number;
}

function parseTiffExif(buffer: ArrayBuffer): TiffExifInfo {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const info: TiffExifInfo = {};
  if (buffer.byteLength < 16) return info;

  // Check TIFF header inside file or after JPEG APP1 EXIF marker
  let tiffStart = -1;
  if (
    (bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a && bytes[3] === 0x00) ||
    (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00 && bytes[3] === 0x2a)
  ) {
    tiffStart = 0;
  } else if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    // Search for "Exif\0\0" in first 64KB of JPEG
    const limit = Math.min(bytes.length - 12, 65536);
    for (let i = 2; i < limit; i++) {
      if (
        bytes[i] === 0x45 &&
        bytes[i + 1] === 0x78 &&
        bytes[i + 2] === 0x69 &&
        bytes[i + 3] === 0x66 &&
        bytes[i + 4] === 0x00 &&
        bytes[i + 5] === 0x00
      ) {
        tiffStart = i + 6;
        break;
      }
    }
  }

  if (tiffStart < 0 || tiffStart + 8 > bytes.length) return info;
  const littleEndian = bytes[tiffStart] === 0x49 && bytes[tiffStart + 1] === 0x49;
  const ifd0Offset = readU32(view, tiffStart + 4, littleEndian);
  const ifd0Abs = tiffStart + ifd0Offset;
  if (ifd0Abs + 2 > bytes.length) return info;

  const entries = Math.min(readU16(view, ifd0Abs, littleEndian), 120);
  let exifIfdPtr = 0;

  for (let i = 0; i < entries; i++) {
    const entryOffset = ifd0Abs + 2 + i * 12;
    if (entryOffset + 12 > bytes.length) break;
    const tag = readU16(view, entryOffset, littleEndian);
    const count = readU32(view, entryOffset + 4, littleEndian);
    const valOrPtr = readU32(view, entryOffset + 8, littleEndian);

    if (tag === 0x010f && count > 1 && count < 64) {
      info.make = readAscii(bytes, tiffStart + valOrPtr, count);
    } else if (tag === 0x0110 && count > 1 && count < 64) {
      info.model = readAscii(bytes, tiffStart + valOrPtr, count);
    } else if (tag === 0x0102) {
      // BitsPerSample
      info.bitDepth = count === 1 ? valOrPtr : readU16(view, tiffStart + valOrPtr, littleEndian);
    } else if (tag === 0x8769) {
      exifIfdPtr = tiffStart + valOrPtr;
    }
  }

  if (exifIfdPtr > 0 && exifIfdPtr + 2 < bytes.length) {
    const exifEntries = Math.min(readU16(view, exifIfdPtr, littleEndian), 120);
    for (let i = 0; i < exifEntries; i++) {
      const entryOffset = exifIfdPtr + 2 + i * 12;
      if (entryOffset + 12 > bytes.length) break;
      const tag = readU16(view, entryOffset, littleEndian);
      const valOrPtr = readU32(view, entryOffset + 8, littleEndian);
      if (tag === 0x8827) {
        info.iso = readU16(view, entryOffset + 8, littleEndian);
      } else if (tag === 0x829d) {
        const num = readU32(view, tiffStart + valOrPtr, littleEndian);
        const den = readU32(view, tiffStart + valOrPtr + 4, littleEndian);
        if (den > 0 && num > 0) info.aperture = `f/${(num / den).toFixed(1)}`;
      } else if (tag === 0x829a) {
        const num = readU32(view, tiffStart + valOrPtr, littleEndian);
        const den = readU32(view, tiffStart + valOrPtr + 4, littleEndian);
        if (den > 0 && num > 0) {
          info.shutter = num >= den ? `${(num / den).toFixed(1)}s` : `1/${Math.round(den / num)}s`;
        }
      }
    }
  }

  return info;
}

/**
 * Scans RAW / DNG / CR2 / NEF / ARW byte buffers for embedded full-resolution
 * JPEG preview streams (SOI 0xFFD8FF .. EOI 0xFFD9) and returns the largest valid preview.
 */
function extractLargestEmbeddedJpeg(bytes: Uint8Array): Blob | null {
  const candidates: { start: number; end: number }[] = [];
  for (let i = 0; i < bytes.length - 4; i++) {
    if (bytes[i] === 0xff && bytes[i + 1] === 0xd8 && bytes[i + 2] === 0xff) {
      // Find matching EOI
      for (let j = i + 4; j < bytes.length - 1; j++) {
        if (bytes[j] === 0xff && bytes[j + 1] === 0xd9) {
          const len = j + 2 - i;
          if (len > 12000) {
            candidates.push({ start: i, end: j + 2 });
          }
          i = j + 1;
          break;
        }
      }
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.end - b.start - (a.end - a.start));
  const best = candidates[0];
  return new Blob([bytes.slice(best.start, best.end)], { type: 'image/jpeg' });
}

export async function decodeImageFile(file: File): Promise<{
  bitmap: ImageBitmap;
  srcUrl: string;
  metadata: DecodedImageMetadata;
}> {
  const ext = getExtension(file.name);
  const isRaw = RAW_EXTENSIONS.has(ext);
  const buffer = await file.arrayBuffer();
  const exif = parseTiffExif(buffer);

  const formatLabel = ext ? ext.toUpperCase() : file.type.replace('image/', '').toUpperCase() || 'IMG';

  // Try native browser decode first (handles PNG, JPEG, WebP, AVIF, BMP, and TIFF on Safari)
  try {
    const bitmap = await createImageBitmap(file);
    const srcUrl = URL.createObjectURL(file);
    return {
      bitmap,
      srcUrl,
      metadata: {
        isRaw,
        formatLabel,
        cameraMake: exif.make,
        cameraModel: exif.model,
        iso: exif.iso,
        aperture: exif.aperture,
        shutter: exif.shutter,
        bitDepth: exif.bitDepth || (isRaw ? 14 : 8),
      },
    };
  } catch {
    // Native decode failed — extract embedded RAW preview stream
    const bytes = new Uint8Array(buffer);
    const embeddedBlob = extractLargestEmbeddedJpeg(bytes);
    if (embeddedBlob) {
      const bitmap = await createImageBitmap(embeddedBlob);
      const srcUrl = URL.createObjectURL(embeddedBlob);
      return {
        bitmap,
        srcUrl,
        metadata: {
          isRaw: true,
          formatLabel: `${formatLabel} RAW`,
          cameraMake: exif.make,
          cameraModel: exif.model,
          iso: exif.iso,
          aperture: exif.aperture,
          shutter: exif.shutter,
          bitDepth: exif.bitDepth || 14,
        },
      };
    }
    throw new Error(
      `Could not decode ${file.name}. Ensure the RAW file contains an embedded preview or use DNG, CR2, NEF, ARW, PNG, JPEG, or WebP.`
    );
  }
}

export async function loadSampleImage(url: string): Promise<{
  bitmap: ImageBitmap;
  metadata: DecodedImageMetadata;
}> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load sample image (${res.status})`);
  const blob = await res.blob();
  const bitmap = await createImageBitmap(blob);
  return {
    bitmap,
    metadata: {
      isRaw: true,
      formatLabel: '16-BIT RAW',
      bitDepth: 16,
    },
  };
}
