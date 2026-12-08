/**
 * Render a 4:5 (1080 x 1350) Instagram-ready GYMspot branded poster onto Canvas.
 * Returns a Blob/File ready to upload to Supabase Storage.
 */
function loadImageCors(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export async function generateIg45PosterFile({
  imageUrl,
  title = '肌動組 GYMspot',
  subtitle = '全台場租健身房即時預約',
  priceText = 'NT$ 200 / 小時',
  footerText = 'gymspot.space · 自由教練 · 線上即時預約'
}) {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Dark background
  ctx.fillStyle = '#090d14';
  ctx.fillRect(0, 0, W, H);

  // Top photo area (1080 x 860)
  const photoH = 860;
  if (imageUrl) {
    try {
      const img = await loadImageCors(imageUrl);
      const scale = Math.max(W / img.width, photoH / img.height);
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      const dx = (W - drawW) / 2;
      const dy = (photoH - drawH) / 2;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, photoH);
      ctx.clip();
      ctx.drawImage(img, dx, dy, drawW, drawH);
      ctx.restore();
    } catch {
      // Fallback gradient if CORS fails
      const g = ctx.createLinearGradient(0, 0, W, photoH);
      g.addColorStop(0, '#111827');
      g.addColorStop(1, '#1e293b');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, photoH);
    }
  }

  // Smooth gradient fade from photo into dark info panel
  const fade = ctx.createLinearGradient(0, photoH - 220, 0, photoH + 20);
  fade.addColorStop(0, 'rgba(9, 13, 20, 0)');
  fade.addColorStop(1, 'rgba(9, 13, 20, 1)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, photoH - 220, W, 240);

  // Helper to wrap text cleanly into lines
  const wrapTextLines = (text, maxWidth, maxLines = 2) => {
    const words = String(text || '').split('');
    const lines = [];
    let current = '';
    for (const ch of words) {
      const test = current + ch;
      if (ctx.measureText(test).width > maxWidth && current.length > 0) {
        lines.push(current);
        current = ch;
        if (lines.length >= maxLines) break;
      } else {
        current = test;
      }
    }
    if (current && lines.length < maxLines) lines.push(current);
    return lines;
  };

  // Title (left, wrapped) & Price text (right-aligned, green text without box)
  const titleY = 895;
  let priceWidth = 0;
  if (priceText) {
    ctx.save();
    ctx.fillStyle = '#b4ff04';
    ctx.font = '900 38px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    priceWidth = ctx.measureText(priceText).width + 32;
    ctx.fillText(priceText, W - 56, titleY + 6);
    ctx.restore();
  }

  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 50px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const titleMaxW = W - 112 - priceWidth;
  const titleLines = wrapTextLines(title, titleMaxW, 2);
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, 56, titleY + idx * 62);
  });

  // Subtitle / Location (wrapped)
  const subY = titleY + titleLines.length * 62 + 16;
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 32px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
  const subLines = wrapTextLines(subtitle, W - 112, 2);
  subLines.forEach((line, idx) => {
    ctx.fillText(line, 56, subY + idx * 44);
  });

  // Divider line
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(56, 1185, W - 112, 2);

  // Footer
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 26px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
  ctx.fillText(footerText, 56, 1225, W - 112);

  const blob = await new Promise((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92)
  );
  if (!blob) return null;
  return new File([blob], `ig-poster-${Date.now()}.jpg`, { type: 'image/jpeg' });
}

