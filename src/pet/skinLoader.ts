import { defaultFaces, type FaceKey } from './config';

function loadImgFromUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

/**
 * Turn ANY single uploaded photo (boss, friend, rival, pet!) into a clean 1:1
 * deformable bust cutout ready for the WebGL2 squish/punch/fire engine.
 * - If the PNG/WebP already has transparent corners, preserves its native cutout.
 * - If it's a rectangular photo (JPG/PNG), center-crops to 1:1 and applies a
 *   clean soft-edged circular avatar mask so it floats cleanly on the desktop.
 */
async function prepareSinglePhotoCutout(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const raw = await loadImgFromUrl(url);
    const size = 768;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;

    // Center square crop
    const side = Math.min(raw.naturalWidth, raw.naturalHeight);
    const sx = (raw.naturalWidth - side) / 2;
    const sy = (raw.naturalHeight - side) / 2;
    ctx.drawImage(raw, sx, sy, side, side, 0, 0, size, size);

    // Check if corners already have transparency (pre-cutout PNG/WebP)
    const samplePts = [
      ctx.getImageData(4, 4, 1, 1).data[3],
      ctx.getImageData(size - 5, 4, 1, 1).data[3],
      ctx.getImageData(4, size - 5, 1, 1).data[3],
      ctx.getImageData(size - 5, size - 5, 1, 1).data[3],
    ];
    const alreadyCutout = samplePts.some((a) => a < 30);

    if (!alreadyCutout) {
      // Apply a crisp circular cutout mask with subtle 2px anti-aliased edge
      const masked = document.createElement('canvas');
      masked.width = size;
      masked.height = size;
      const mctx = masked.getContext('2d')!;
      mctx.save();
      mctx.beginPath();
      mctx.arc(size / 2, size / 2, size * 0.44, 0, Math.PI * 2);
      mctx.closePath();
      mctx.clip();
      mctx.drawImage(c, 0, 0);
      mctx.restore();
      const dataUrl = masked.toDataURL('image/png');
      return await loadImgFromUrl(dataUrl);
    }

    const dataUrl = c.toDataURL('image/png');
    return await loadImgFromUrl(dataUrl);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function loadImageFromDataUrl(dataUrl: string): Promise<HTMLImageElement> {
  return loadImgFromUrl(dataUrl);
}

/**
 * Import either:
 * - A single photo (1 file) -> turns into an instant stress-relief target
 * - Multiple files / expression folder -> maps filenames (base, g_ouch, x_dizzy, etc.)
 */
export async function importCustomSkin(
  fileList: FileList | File[],
): Promise<{
  name: string;
  images: Map<string, HTMLImageElement>;
  isSinglePhoto: boolean;
  dataUrl?: string;
} | null> {
  const files = Array.from(fileList).filter((f) => /\.(png|jpe?g|webp|gif)$/i.test(f.name));
  if (!files.length) return null;

  if (files.length === 1) {
    const img = await prepareSinglePhotoCutout(files[0]);
    const images = new Map<string, HTMLImageElement>([['base', img]]);
    const label = files[0].name.replace(/\.[^.]+$/, '');
    return { name: label, images, isSinglePhoto: true, dataUrl: img.src };
  }

  const validKeys = new Set<string>(Object.keys(defaultFaces));
  const images = new Map<string, HTMLImageElement>();
  let fallbackImg: HTMLImageElement | null = null;

  for (const file of files) {
    const stem = file.name.replace(/\.[^.]+$/, '').toLowerCase();
    const img = await prepareSinglePhotoCutout(file);
    if (!fallbackImg) fallbackImg = img;
    if (validKeys.has(stem)) {
      images.set(stem as FaceKey, img);
    }
  }

  if (!images.has('base') && fallbackImg) {
    images.set('base', fallbackImg);
  }

  return {
    name: `自定义皮肤 (${images.size} 表情)`,
    images,
    isSinglePhoto: false,
  };
}
