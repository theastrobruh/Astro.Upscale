import alpineImg from '../assets/images/sample_alpine_raw_1795664869905.jpg';
import watchImg from '../assets/images/sample_macro_watch_1795664870413.jpg';
import coastImg from '../assets/images/sample_nordic_coast_1795664871221.jpg';

export interface SampleAsset {
  id: string;
  name: string;
  url: string;
  cameraMake: string;
  cameraModel: string;
  iso: number;
  aperture: string;
  shutter: string;
}

export const SAMPLE_ASSETS: SampleAsset[] = [
  {
    id: 'sample-alpine',
    name: 'Alpine_BlueHour.dng',
    url: alpineImg,
    cameraMake: 'Leica',
    cameraModel: 'SL3 · 16-bit DNG',
    iso: 400,
    aperture: 'f/5.6',
    shutter: '1/125s',
  },
  {
    id: 'sample-watch',
    name: 'Caliber_Macro.cr2',
    url: watchImg,
    cameraMake: 'Canon',
    cameraModel: 'EOS R5 · Macro 100mm',
    iso: 200,
    aperture: 'f/8.0',
    shutter: '1/60s',
  },
  {
    id: 'sample-coast',
    name: 'Nordic_Concrete.nef',
    url: coastImg,
    cameraMake: 'Nikon',
    cameraModel: 'Z8 · 24-70mm S',
    iso: 800,
    aperture: 'f/4.0',
    shutter: '1/80s',
  },
];
