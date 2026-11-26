import type { WatermarkConfig, WatermarkPosition } from '../types/upscaler';

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function resolveAnchorCenter(
  position: WatermarkPosition,
  imgW: number,
  imgH: number,
  itemW: number,
  itemH: number,
  margin: number
): { cx: number; cy: number } {
  let cx = imgW / 2;
  let cy = imgH / 2;

  if (position.endsWith('left')) cx = margin + itemW / 2;
  else if (position.endsWith('right')) cx = imgW - margin - itemW / 2;

  if (position.startsWith('top')) cy = margin + itemH / 2;
  else if (position.startsWith('bottom')) cy = imgH - margin - itemH / 2;

  return { cx, cy };
}

export function drawWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  watermark: WatermarkConfig,
  loadedLogoImg?: HTMLImageElement | null
) {
  if (!watermark.enabled) return;

  const minSide = Math.min(width, height);
  const margin = Math.max(8, (watermark.marginPct / 100) * minSide);
  const baseFontSize = Math.max(12, Math.round((watermark.scale / 100) * minSide));
  const rad = (watermark.rotation * Math.PI) / 180;

  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(1, watermark.opacity / 100));

  // Mode 1: Custom Uploaded Logo
  if (watermark.styleMode === 'logo' && loadedLogoImg && loadedLogoImg.naturalWidth > 0) {
    const logoAspect = loadedLogoImg.naturalWidth / loadedLogoImg.naturalHeight;
    const targetH = Math.max(18, baseFontSize * 2.4);
    const targetW = targetH * logoAspect;
    const { cx, cy } = resolveAnchorCenter(
      watermark.position,
      width,
      height,
      targetW,
      targetH,
      margin
    );

    ctx.translate(cx, cy);
    ctx.rotate(rad);
    if (watermark.shadowEnabled) {
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = Math.max(4, targetH * 0.12);
      ctx.shadowOffsetY = Math.max(1, targetH * 0.04);
    }
    ctx.drawImage(loadedLogoImg, -targetW / 2, -targetH / 2, targetW, targetH);
    ctx.restore();
    return;
  }

  const rawText = watermark.text.trim();
  if (!rawText) {
    ctx.restore();
    return;
  }

  const displayText = watermark.uppercase ? rawText.toUpperCase() : rawText;
  const subText = watermark.uppercase ? watermark.subtext.trim().toUpperCase() : watermark.subtext.trim();
  const fontStyle = watermark.italic ? 'italic ' : '';
  const fontWeight = watermark.fontFamily === 'Pacifico' ? '400' : '600';
  const fontString = `${fontStyle}${fontWeight} ${baseFontSize}px "${watermark.fontFamily}", sans-serif`;

  ctx.font = fontString;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';

  const ctxWithSpacing = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  if ('letterSpacing' in ctxWithSpacing) {
    ctxWithSpacing.letterSpacing = `${(watermark.letterSpacing * baseFontSize * 0.025).toFixed(1)}px`;
  }

  // Mode 2: Tiled Diagonal Guard
  if (watermark.styleMode === 'tiled') {
    const grid = Math.max(2, Math.min(5, watermark.tileDensity));
    const stepX = width / grid;
    const stepY = height / grid;
    const tileRad = ((watermark.rotation === 0 ? -28 : watermark.rotation) * Math.PI) / 180;

    if (watermark.shadowEnabled) {
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = Math.max(2, baseFontSize * 0.15);
    }

    for (let gy = 0; gy <= grid; gy++) {
      for (let gx = 0; gx <= grid; gx++) {
        const offsetX = gy % 2 === 1 ? stepX * 0.5 : 0;
        const px = gx * stepX + offsetX;
        const py = gy * stepY;

        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(tileRad);
        if (watermark.outlineEnabled) {
          ctx.lineWidth = Math.max(1.5, baseFontSize * 0.08);
          ctx.strokeStyle = 'rgba(0,0,0,0.65)';
          ctx.strokeText(displayText, 0, 0);
        }
        ctx.fillStyle = watermark.color;
        ctx.fillText(displayText, 0, 0);
        ctx.restore();
      }
    }

    ctx.restore();
    return;
  }

  const textMetrics = ctx.measureText(displayText);
  const textWidth = textMetrics.width;

  // Mode 3: Studio Badge Pill (Main + Optional Subtext)
  if (watermark.styleMode === 'badge') {
    const subSize = Math.max(9, Math.round(baseFontSize * 0.48));
    let subWidth = 0;
    if (subText) {
      ctx.font = `500 ${subSize}px "${watermark.fontFamily}", sans-serif`;
      subWidth = ctx.measureText(subText).width;
      ctx.font = fontString;
    }

    const padX = baseFontSize * 0.8;
    const padY = baseFontSize * 0.45;
    const boxW = Math.max(textWidth, subWidth) + padX * 2;
    const lineGap = subText ? baseFontSize * 0.2 : 0;
    const boxH = baseFontSize + (subText ? subSize + lineGap : 0) + padY * 2;
    const scaledRadius = (watermark.badgeRadius / 16) * baseFontSize * 0.9;

    const { cx, cy } = resolveAnchorCenter(watermark.position, width, height, boxW, boxH, margin);
    ctx.translate(cx, cy);
    ctx.rotate(rad);

    if (watermark.shadowEnabled) {
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = Math.max(6, baseFontSize * 0.4);
      ctx.shadowOffsetY = Math.max(2, baseFontSize * 0.1);
    }

    ctx.fillStyle = watermark.badgeColor;
    roundRectPath(ctx, -boxW / 2, -boxH / 2, boxW, boxH, scaledRadius);
    ctx.fill();

    // Subtle crisp border inside badge
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = Math.max(1, baseFontSize * 0.04);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.stroke();

    ctx.fillStyle = watermark.color;
    const mainY = subText ? -(subSize + lineGap) / 2 : 0;
    ctx.font = fontString;
    ctx.fillText(displayText, 0, mainY);

    if (subText) {
      ctx.font = `500 ${subSize}px "${watermark.fontFamily}", sans-serif`;
      ctx.globalAlpha = Math.max(0.05, Math.min(1, (watermark.opacity / 100) * 0.78));
      ctx.fillText(subText, 0, mainY + baseFontSize * 0.56 + lineGap);
    }

    ctx.restore();
    return;
  }

  // Mode 4: Classic Typography Overlay
  const subSize = Math.max(9, Math.round(baseFontSize * 0.44));
  const totalH = subText ? baseFontSize + subSize * 1.25 : baseFontSize;
  const { cx, cy } = resolveAnchorCenter(
    watermark.position,
    width,
    height,
    textWidth,
    totalH,
    margin
  );

  ctx.translate(cx, cy);
  ctx.rotate(rad);

  if (watermark.shadowEnabled) {
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = Math.max(4, baseFontSize * 0.25);
    ctx.shadowOffsetY = Math.max(1, baseFontSize * 0.06);
  }

  const mainY = subText ? -subSize * 0.55 : 0;
  if (watermark.outlineEnabled) {
    ctx.lineWidth = Math.max(1.5, baseFontSize * 0.08);
    ctx.strokeStyle = 'rgba(0,0,0,0.72)';
    ctx.strokeText(displayText, 0, mainY);
  }
  ctx.fillStyle = watermark.color;
  ctx.fillText(displayText, 0, mainY);

  if (subText) {
    ctx.font = `500 ${subSize}px "${watermark.fontFamily}", sans-serif`;
    ctx.globalAlpha = Math.max(0.05, Math.min(1, (watermark.opacity / 100) * 0.82));
    if (watermark.outlineEnabled) {
      ctx.lineWidth = Math.max(1, subSize * 0.08);
      ctx.strokeText(subText, 0, mainY + baseFontSize * 0.65);
    }
    ctx.fillText(subText, 0, mainY + baseFontSize * 0.65);
  }

  ctx.restore();
}
