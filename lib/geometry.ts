import { headRatio, ratio, type Preset } from './presets';
export type Point = { x: number; y: number };
export type Face = {
  crown: Point;
  chin: Point;
  leftEye: Point;
  rightEye: Point;
};
export type Transform = { x: number; y: number; zoom: number; angle: number };
export const initialTransform: Transform = {
  x: 0.5,
  y: 0.5,
  zoom: 1,
  angle: 0,
};
export function rotate(p: Point, angle: number): Point {
  const r = (angle * Math.PI) / 180;
  return {
    x: p.x * Math.cos(r) - p.y * Math.sin(r),
    y: p.x * Math.sin(r) + p.y * Math.cos(r),
  };
}
export function baseScale(iw: number, ih: number, aspect: number) {
  return Math.max(aspect / iw, 1 / ih);
}
export function autoFrame(
  face: Face,
  iw: number,
  ih: number,
  preset: Preset,
): Transform {
  const angle =
    (-Math.atan2(
      face.rightEye.y - face.leftEye.y,
      face.rightEye.x - face.leftEye.x,
    ) *
      180) /
    Math.PI;
  const crown = rotate(face.crown, angle),
    chin = rotate(face.chin, angle);
  const height = Math.max(1, chin.y - crown.y);
  const desiredScale = headRatio(preset) / height;
  const center = { x: (crown.x + chin.x) / 2, y: crown.y + height / 2 };
  // Place the head's centre at 45% of the frame, leaving space for shoulders.
  center.y += 0.05 / desiredScale;
  const sourceCenter = rotate(center, -angle);
  return {
    x: sourceCenter.x / iw,
    y: sourceCenter.y / ih,
    angle,
    zoom: desiredScale / baseScale(iw, ih, ratio(preset)),
  };
}
export function projectPoint(
  point: Point,
  t: Transform,
  iw: number,
  ih: number,
  aspect: number,
): Point {
  const v = rotate({ x: point.x - t.x * iw, y: point.y - t.y * ih }, t.angle);
  const s = baseScale(iw, ih, aspect) * t.zoom;
  return { x: 0.5 + (v.x * s) / aspect, y: 0.5 + v.y * s };
}
export function inversePoint(
  p: Point,
  t: Transform,
  iw: number,
  ih: number,
  aspect: number,
): Point {
  const s = baseScale(iw, ih, aspect) * t.zoom;
  const v = rotate(
    { x: ((p.x - 0.5) * aspect) / s, y: (p.y - 0.5) / s },
    -t.angle,
  );
  return { x: v.x + t.x * iw, y: v.y + t.y * ih };
}
export function cropInside(
  t: Transform,
  iw: number,
  ih: number,
  aspect: number,
) {
  return [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 0, y: 1 },
    { x: 1, y: 1 },
  ].every((p) => {
    const q = inversePoint(p, t, iw, ih, aspect);
    return q.x >= -0.5 && q.x <= iw + 0.5 && q.y >= -0.5 && q.y <= ih + 0.5;
  });
}
export function drawPhoto(
  canvas: HTMLCanvasElement,
  source: CanvasImageSource,
  iw: number,
  ih: number,
  t: Transform,
  background = '#ffffff',
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is unavailable in this browser.');
  const w = canvas.width,
    h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate((t.angle * Math.PI) / 180);
  const s = Math.max(w / iw, h / ih) * t.zoom;
  ctx.scale(s, s);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, -t.x * iw, -t.y * ih, iw, ih);
  ctx.restore();
}
export function sheetLayout(widthMM: number, heightMM: number) {
  const sheetW = 152.4,
    sheetH = 101.6,
    margin = 3,
    gap = 2;
  const cols = Math.floor((sheetW - 2 * margin + gap) / (widthMM + gap));
  const rows = Math.floor((sheetH - 2 * margin + gap) / (heightMM + gap));
  return {
    cols,
    rows,
    count: cols * rows,
    gap,
    x: (sheetW - (cols * widthMM + (cols - 1) * gap)) / 2,
    y: (sheetH - (rows * heightMM + (rows - 1) * gap)) / 2,
  };
}
