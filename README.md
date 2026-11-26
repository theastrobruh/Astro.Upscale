# Astro.Upscale

Standalone, offline-ready (PWA) **4K RAW & photo upscaler** companion to [Astro.Studio](https://theastrobruh.github.io/Astro.Studio/), built by [theAstroBruh](https://github.com/theastrobruh).

## Features
- **Local 4K Upscaling**: WebGPU, WebGL2, and CPU fallback reconstruction with edge-adaptive sharpening, bilateral noise reduction, RAW tone controls, and organic film grain.
- **RAW & Photo Decoding**: Client-side TIFF/EXIF parser supporting DNG, CR2, NEF, ARW, TIFF, PNG, JPEG, and WebP with zero cloud uploads.
- **Integrated Watermark Studio**: Text, badge, tiled guard, and custom PNG/SVG logo watermarks with live split-view preview and 4K/batch export compositing.
- **Batch Processing & Presets**: Multi-image queue, format conversion presets (PNG, WebP, JPEG, AVIF), custom preset storage, and client-side ZIP export.

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## GitHub Actions & GitHub Pages

Pushes to `main` automatically run `npm run lint` and `npm run build`, then deploy `./dist` to GitHub Pages via `.github/workflows/deploy.yml`.

To enable GitHub Pages on your repository:
1. Open **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Push to `main` or trigger **Run workflow** in the **Actions** tab.
