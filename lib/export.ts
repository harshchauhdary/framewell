import { drawPhoto, sheetLayout, type Transform } from './geometry';
import { outputSize, type Preset } from './presets';
export function withJpegDpi(bytes: Uint8Array, dpi = 300): Uint8Array {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8)
    throw new Error('Invalid JPEG image.');
  const result = bytes.slice();
  for (let i = 2; i + 17 < result.length;) {
    if (result[i] !== 0xff) break;
    const marker = result[i + 1];
    if (marker === 0xda || marker === 0xd9) break;
    const len = (result[i + 2] << 8) | result[i + 3];
    if (len < 2) break;
    if (
      marker === 0xe0 &&
      String.fromCharCode(...result.slice(i + 4, i + 9)) === 'JFIF\0'
    ) {
      result[i + 11] = 1;
      result[i + 12] = dpi >> 8;
      result[i + 13] = dpi & 255;
      result[i + 14] = dpi >> 8;
      result[i + 15] = dpi & 255;
      return result;
    }
    i += len + 2;
  }
  const header = new Uint8Array([
    255,
    224,
    0,
    16,
    74,
    70,
    73,
    70,
    0,
    1,
    1,
    1,
    dpi >> 8,
    dpi & 255,
    dpi >> 8,
    dpi & 255,
    0,
    0,
  ]);
  const out = new Uint8Array(bytes.length + header.length);
  out.set(bytes.slice(0, 2));
  out.set(header, 2);
  out.set(bytes.slice(2), 2 + header.length);
  return out;
}
function crc32(a: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of a) {
    crc ^= byte;
    for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
export function withPngDpi(bytes: Uint8Array, dpi = 300): Uint8Array {
  const chunk = new Uint8Array(21),
    view = new DataView(chunk.buffer);
  view.setUint32(0, 9);
  chunk.set([112, 72, 89, 115], 4);
  const ppm = Math.round(dpi / 0.0254);
  view.setUint32(8, ppm);
  view.setUint32(12, ppm);
  chunk[16] = 1;
  view.setUint32(17, crc32(chunk.slice(4, 17)));
  const parts: Uint8Array[] = [bytes.slice(0, 8)];
  let at = 8,
    inserted = false;
  while (at + 12 <= bytes.length) {
    const len = new DataView(bytes.buffer, bytes.byteOffset + at, 4).getUint32(
      0,
    );
    const end = at + len + 12;
    if (end > bytes.length) throw new Error('Invalid PNG image.');
    const type = String.fromCharCode(...bytes.slice(at + 4, at + 8));
    if (type !== 'pHYs') parts.push(bytes.slice(at, end));
    if (type === 'IHDR') {
      parts.push(chunk);
      inserted = true;
    }
    at = end;
  }
  if (!inserted) throw new Error('Invalid PNG image.');
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}
async function blobOf(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number,
) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) =>
        b
          ? resolve(b)
          : reject(new Error('The browser could not export this image.')),
      type,
      quality,
    ),
  );
}
export async function exportPhoto({
  photo,
  source,
  transform,
  preset,
  background,
  format,
  sheet,
}: {
  photo: { width: number; height: number };
  source: CanvasImageSource;
  transform: Transform;
  preset: Preset;
  background: string;
  format: 'jpeg' | 'png';
  sheet: boolean;
}) {
  if (sheet && preset.digitalOnly)
    throw new Error('This digital preset does not support print sheets.');
  if (!sheet && preset.jpegOnly && format !== 'jpeg')
    throw new Error('This document requires a JPG file.');

  const [w, h] = outputSize(preset);
  if (![w, h].every((value) => Number.isSafeInteger(value) && value > 0))
    throw new Error('Choose valid photo dimensions.');
  const single = document.createElement('canvas');
  single.width = w;
  single.height = h;
  drawPhoto(single, source, photo.width, photo.height, transform, background);
  let canvas = single;
  if (sheet) {
    canvas = document.createElement('canvas');
    canvas.width = 1800;
    canvas.height = 1200;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is unavailable in this browser.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const layout = sheetLayout(preset.width, preset.height);
    if (layout.count < 1)
      throw new Error('This photo is too large for a 4 × 6 inch sheet.');
    const px = 300 / 25.4;
    for (let y = 0; y < layout.rows; y++)
      for (let x = 0; x < layout.cols; x++) {
        // Round each origin independently so gaps don't accumulate rounding
        // error. Copy the finished photo at 1:1 without resampling it.
        const dx = Math.round(
            (layout.x + x * (preset.width + layout.gap)) * px,
          ),
          dy = Math.round((layout.y + y * (preset.height + layout.gap)) * px);
        ctx.drawImage(single, dx, dy);
        ctx.strokeStyle = '#bbbbbb';
        ctx.lineWidth = 0.7;
        for (const [cx, cy, sx, sy] of [
          [dx, dy, -1, -1],
          [dx + w, dy, 1, -1],
          [dx, dy + h, -1, 1],
          [dx + w, dy + h, 1, 1],
        ]) {
          ctx.beginPath();
          ctx.moveTo(cx + sx * 3, cy);
          ctx.lineTo(cx + sx * 10, cy);
          ctx.moveTo(cx, cy + sy * 3);
          ctx.lineTo(cx, cy + sy * 10);
          ctx.stroke();
        }
      }
  }
  const mime = `image/${format}`;
  async function encode(quality: number) {
    const blob = await blobOf(canvas, mime, quality);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const tagged = format === 'jpeg' ? withJpegDpi(bytes) : withPngDpi(bytes);
    return new Blob([tagged as BlobPart], { type: mime });
  }
  // Satisfy upload limits whether a portal uses decimal or binary kilobytes.
  const min = sheet ? 0 : (preset.minKB ?? 0) * 1024;
  const max = sheet ? Infinity : (preset.maxKB ?? Infinity) * 1000;
  let finalBlob = await encode(0.95);
  if (format === 'jpeg' && (finalBlob.size < min || finalBlob.size > max)) {
    // Compare the actual tagged file, including any added JFIF header.
    let low = finalBlob.size < min ? 96 : 0;
    let high = finalBlob.size < min ? 100 : 94;
    while (low <= high) {
      const quality = Math.floor((low + high) / 2);
      const candidate = await encode(quality / 100);
      if (candidate.size > max) {
        high = quality - 1;
      } else {
        finalBlob = candidate;
        low = quality + 1;
      }
    }
  }
  if (finalBlob.size < min)
    throw new Error(
      'The photo is below the required minimum file size. Use a more detailed, higher-resolution original.',
    );
  if (finalBlob.size > max)
    throw new Error('The exported file exceeds this document’s size limit.');
  const url = URL.createObjectURL(finalBlob),
    a = document.createElement('a');
  a.href = url;
  a.download = `framewell-${preset.id}${sheet ? '-4x6-sheet' : ''}.${format === 'jpeg' ? 'jpg' : 'png'}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
