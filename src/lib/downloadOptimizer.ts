export type DownloadTier = 'free-lite' | 'full-hd' | 'high-compression';

function isRasterImageBlob(blob: Blob): boolean {
  const t = (blob.type || '').toLowerCase();
  return t === 'image/jpeg' || t === 'image/jpg' || t === 'image/png' || t === 'image/webp';
}

function loadBlobAsImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode image for compression.'));
    };
    img.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, mime, quality));
}

function replaceExt(filename: string, ext: string): string {
  const idx = filename.lastIndexOf('.');
  return idx > 0 ? `${filename.slice(0, idx)}.${ext}` : `${filename}.${ext}`;
}

/**
 * Produces either a reduced-KB "Lite" copy for free tier or an aggressively compressed
 * copy for the High Compression tier. Non-image blobs are returned unmodified.
 */
export async function optimizeBlobForTier(
  blob: Blob,
  filename: string,
  tier: DownloadTier,
  opts: { freeMaxKb?: number; freeQualityPercent?: number } = {}
): Promise<{ blob: Blob; filename: string; optimized: boolean }> {
  if (tier === 'full-hd' || !isRasterImageBlob(blob)) {
    return { blob, filename, optimized: false };
  }

  try {
    const img = await loadBlobAsImage(blob);
    const isLite = tier === 'free-lite';
    const maxKb = Math.max(20, Number(opts.freeMaxKb) || 150);
    const targetBytes = isLite ? maxKb * 1024 : Math.max(18 * 1024, Math.min(blob.size * 0.45, 90 * 1024));
    const maxDim = isLite ? 1280 : Math.min(1920, Math.max(img.naturalWidth, img.naturalHeight));

    let scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight, 1));
    let quality = isLite
      ? Math.max(0.25, Math.min(0.85, (Number(opts.freeQualityPercent) || 55) / 100))
      : 0.62;
    const outMime = blob.type === 'image/png' ? 'image/webp' : 'image/jpeg';
    const outExt = outMime === 'image/webp' ? 'webp' : 'jpg';

    let bestBlob: Blob | null = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) break;
      if (outMime === 'image/jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
      }
      ctx.drawImage(img, 0, 0, w, h);
      const cand = await canvasToBlob(canvas, outMime, quality);
      if (cand) {
        bestBlob = cand;
        if (cand.size <= targetBytes) break;
      }
      scale *= 0.82;
      quality = Math.max(0.22, quality - 0.12);
    }

    if (bestBlob && bestBlob.size < blob.size) {
      const suffix = isLite ? '_lite' : '_compressed';
      const base = replaceExt(filename, outExt);
      const dot = base.lastIndexOf('.');
      const tagged = dot > 0 ? `${base.slice(0, dot)}${suffix}${base.slice(dot)}` : `${base}${suffix}`;
      return { blob: bestBlob, filename: tagged, optimized: true };
    }
    return { blob, filename, optimized: false };
  } catch {
    return { blob, filename, optimized: false };
  }
}
