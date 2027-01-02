/** A picked screenshot → a JPEG data URL at most 1600 px on its long edge, shrunk in the browser (no package). */

export const MAX_EDGE = 1600;
export const JPEG_QUALITY = 0.8;
/** If the browser can't shrink it, the original is sent only if it is this small. */
const MAX_UNSHRUNK_BYTES = 2_000_000;

export class PictureError extends Error {
  constructor() {
    super('That picture can’t be read. Try a screenshot (JPEG or PNG).');
    this.name = 'PictureError';
  }
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new PictureError());
    reader.readAsDataURL(file);
  });
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new PictureError());
    img.src = url;
  });
}

async function shrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const scale = Math.min(1, MAX_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new PictureError();
    ctx.fillStyle = '#fff'; // transparent PNGs become white, not black
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const out = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
    if (!out.startsWith('data:image/jpeg')) throw new PictureError();
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function pictureToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new PictureError();
  try {
    return await shrink(file);
  } catch {
    // No canvas (an old browser, or tests): send the original if it is a small JPEG, PNG or WebP.
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > MAX_UNSHRUNK_BYTES) throw new PictureError();
    return readAsDataUrl(file);
  }
}
