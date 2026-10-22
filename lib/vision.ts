import type { Face } from './geometry';
type Landmark = { x: number; y: number; z?: number };
type Response = {
  id: number;
  error?: string;
  count?: number;
  landmarks?: Landmark[];
  values?: Float32Array;
  width?: number;
  height?: number;
};
let worker: Worker | null = null;
let nextID = 0;
const pending = new Map<
  number,
  {
    resolve: (v: Response) => void;
    reject: (e: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  }
>();
function stopWorker(message: string) {
  worker?.terminate();
  worker = null;
  for (const entry of pending.values()) {
    clearTimeout(entry.timer);
    entry.reject(new Error(message));
  }
  pending.clear();
}
function getWorker() {
  if (worker) return worker;
  worker = new Worker('/vision-worker.js');
  worker.onmessage = ({ data }: { data: Response }) => {
    const entry = pending.get(data.id);
    if (!entry) return;
    clearTimeout(entry.timer);
    pending.delete(data.id);
    if (data.error) entry.reject(new Error(data.error));
    else entry.resolve(data);
  };
  worker.onerror = () => stopWorker('The image worker could not start.');
  return worker;
}
async function infer(
  kind: 'detect' | 'segment',
  canvas: HTMLCanvasElement,
): Promise<Response> {
  const w = getWorker(),
    id = ++nextID;
  const bitmap = await createImageBitmap(canvas);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => stopWorker('Image processing timed out. Please retry.'),
      90000,
    );
    pending.set(id, { resolve, reject, timer });
    try {
      w.postMessage({ id, kind, bitmap }, [bitmap]);
    } catch (e) {
      clearTimeout(timer);
      pending.delete(id);
      bitmap.close();
      reject(e);
    }
  });
}
export async function detectFace(
  canvas: HTMLCanvasElement,
): Promise<{ count: number; face: Face | null }> {
  const result = await infer('detect', canvas);
  if (!result.landmarks || result.count !== 1)
    return { count: result.count ?? 0, face: null };
  const point = (i: number) => ({
    x: result.landmarks![i].x * canvas.width,
    y: result.landmarks![i].y * canvas.height,
  });
  const chin = point(152),
    forehead = point(10);
  // Face meshes end at the upper forehead. Extrapolation estimates the anatomical
  // crown, which remains user-adjustable and must never be labelled certified.
  const crown = {
    x: forehead.x + (forehead.x - chin.x) * 0.18,
    y: forehead.y + (forehead.y - chin.y) * 0.18,
  };
  const eyes = [point(33), point(263)].sort((a, b) => a.x - b.x);
  return {
    count: 1,
    face: { crown, chin, leftEye: eyes[0], rightEye: eyes[1] },
  };
}
export async function removeBackground(
  source: HTMLCanvasElement,
): Promise<HTMLCanvasElement> {
  // A bounded inference image keeps mask processing manageable on phones.
  const small = document.createElement('canvas'),
    s = Math.min(1, 1536 / Math.max(source.width, source.height));
  small.width = Math.round(source.width * s);
  small.height = Math.round(source.height * s);
  small.getContext('2d')!.drawImage(source, 0, 0, small.width, small.height);
  const result = await infer('segment', small);
  if (!result.values || !result.width || !result.height)
    throw new Error('No foreground mask was returned.');
  const mask = document.createElement('canvas');
  mask.width = result.width;
  mask.height = result.height;
  const ctx = mask.getContext('2d')!,
    pixels = ctx.createImageData(mask.width, mask.height);
  for (let i = 0; i < result.values.length; i++) {
    const a = Math.max(0, Math.min(1, (result.values[i] - 0.15) / 0.7));
    pixels.data[i * 4] = 255;
    pixels.data[i * 4 + 1] = 255;
    pixels.data[i * 4 + 2] = 255;
    pixels.data[i * 4 + 3] = Math.round(a * a * (3 - 2 * a) * 255);
  }
  ctx.putImageData(pixels, 0, 0);
  const out = document.createElement('canvas');
  out.width = source.width;
  out.height = source.height;
  const outCtx = out.getContext('2d')!;
  outCtx.drawImage(source, 0, 0);
  outCtx.globalCompositeOperation = 'destination-in';
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';
  outCtx.drawImage(mask, 0, 0, out.width, out.height);
  outCtx.globalCompositeOperation = 'source-over';
  return out;
}

export function cancelProcessing() {
  stopWorker('Processing cancelled.');
}
