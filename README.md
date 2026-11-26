<div align="center">

<a href="https://theastrobruh.github.io/Astro.Upscale/">
  <img src="public/icon.svg" alt="Astro.Upscale — 4K RAW & Photo Upscaler" width="120"/>
</a>

<h1>Astro.Upscale</h1>

> **Escalador 4K RAW y fotográfico independiente y listo para funcionar offline (PWA), compañero de [Astro.Studio](https://theastrobruh.github.io/Astro.Studio/). Aceleración por GPU, grano de película orgánico, marcas de agua, lotes en ZIP y presets de exportación. Cero subidas a la nube, 100% local en tu navegador.**

[![CI/CD](https://img.shields.io/badge/CI%2FCD-GitHub%20Actions-2088FF?logo=githubactions&logoColor=white)](https://github.com/theastrobruh/Astro.Upscale/actions)
[![GitHub Pages](https://img.shields.io/badge/Live%20on-GitHub%20Pages-222?logo=github&logoColor=white)](https://theastrobruh.github.io/Astro.Upscale/)
[![PWA Ready](https://img.shields.io/badge/PWA-Offline%20Ready-5A0FC8?logo=pwa&logoColor=white)](https://theastrobruh.github.io/Astro.Upscale/)
[![React 19](https://img.shields.io/badge/React%2019-v19.0.1-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-v7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-v8.3-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-v4-38B2AC?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Version](https://img.shields.io/badge/Version-v1.0.0-00E5FF)](#)
[![Ko-fi](https://img.shields.io/badge/Support-Ko--fi-FF5E5B?logo=ko-fi&logoColor=white)](https://ko-fi.com/theastrobruh)

<br/>

[**⚡ Open Astro.Upscale**](https://theastrobruh.github.io/Astro.Upscale/) · [**🎨 Astro.Studio**](https://theastrobruh.github.io/Astro.Studio/) · [**🚀 the.astro.os**](https://theastrobruh.github.io/the.astro.os/) · [**🎴 CardGram**](https://theastrobruh.github.io/CardGram/) · [**🖨️ Inkra**](https://theastrobruh.github.io/Inkra/) · [**☕ Support the Project**](https://ko-fi.com/theastrobruh)

</div>

---

## ✨ Un Ecosistema: theAstroBruh Universe

**Astro.Upscale** forma parte del ecosistema creativo desarrollado por **[theAstroBruh](https://github.com/theastrobruh)**, compartiendo la misma filosofía de ingeniería web: herramientas creativas rápidas, privadas y ejecutadas directamente en el navegador sin dependencias pesadas ni servidores externos.

```
                          ┌───────────────────────────┐
                          │   theAstroBruh Universe   │
                          └─────────────┬─────────────┘
                                        │
        ┌───────────────────────────────┼───────────────────────────────┐
        ▼                               ▼                               ▼
  the.astro.os                    Astro.Studio                    Astro.Upscale
  Web Desktop OS              Photo & Color Studio             4K RAW & Photo Upscaler
```

---

## 🛠️ Características principales

| | Módulo | Detalles |
|---|---|---|
| ⚡ | **Escalado Local 4K por GPU** | Reconstrucción acelerada con **WebGPU**, **WebGL2** y respaldo en **CPU**, con nitidez adaptativa de bordes, reducción de ruido bilateral, controles tonales RAW y grano de película orgánico. |
| 📷 | **Decodificación RAW y Foto** | Parser TIFF/EXIF del lado del cliente compatible con **DNG, CR2, NEF, ARW, TIFF, PNG, JPEG y WebP**, sin subir archivos a ningún servidor. |
| ⚖️ | **Vista Dividida en Vivo** | Comparación antes/después interactiva en tiempo real para inspeccionar recuperación de detalle, textura y marcas de agua antes de exportar. |
| 💧 | **Estudio de Marcas de Agua** | Texto, insignia, cuadrícula protectora repetida y logotipo personalizado (PNG/SVG) con composición en exportación 4K y por lotes. |
| 📦 | **Lotes ZIP y Presets** | Cola multi-imagen, presets de conversión de formato (**PNG, WebP, JPEG, AVIF**), almacenamiento de presets propios y empaquetado **ZIP** local. |
| 📴 | **PWA Offline-Ready** | Instalable como aplicación independiente con caché local de recursos mediante Service Worker (`vite-plugin-pwa`). |

---

## 💻 Desarrollo local

```bash
# Instalar dependencias
npm install

# Iniciar servidor de desarrollo (http://localhost:3000)
npm run dev

# Verificar tipos y compilar para producción
npm run lint
npm run build
```

---

## 🚀 Despliegue en GitHub Pages

Este repositorio incluye el flujo de trabajo [deploy.yml](.github/workflows/deploy.yml) y la configuración de rutas relativas en [vite.config.ts](vite.config.ts):

1. Sube el proyecto a GitHub en la rama `main`.
2. En **Settings → Pages**, selecciona **Source: GitHub Actions**.
3. Cada `push` a `main` ejecutará `npm ci` (o `npm install`), `npm run lint`, `npm run build` y publicará `dist/` en `https://<usuario>.github.io/Astro.Upscale/`.
