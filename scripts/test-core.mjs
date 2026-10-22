import assert from 'node:assert/strict';
import { readFile, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import vm from 'node:vm';
const dir = await mkdtemp(join(tmpdir(), 'framewell-tests-'));
for (const name of ['presets', 'geometry', 'export']) {
  const input = await readFile(
    new URL(`../lib/${name}.ts`, import.meta.url),
    'utf8',
  );
  const output = ts
    .transpileModule(input, {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.ES2022,
      },
    })
    .outputText.replaceAll("'./presets'", "'./presets.mjs'")
    .replaceAll("'./geometry'", "'./geometry.mjs'");
  await writeFile(join(dir, `${name}.mjs`), output);
}
const { presets, ratio, headRatio, outputSize } = await import(
  pathToFileURL(join(dir, 'presets.mjs'))
);
const {
  autoFrame,
  rotate,
  projectPoint,
  inversePoint,
  cropInside,
  initialTransform,
  sheetLayout,
} = await import(pathToFileURL(join(dir, 'geometry.mjs')));
const { withJpegDpi, withPngDpi } = await import(
  pathToFileURL(join(dir, 'export.mjs'))
);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, `${a} != ${b}`);
let count = 0;
function test(name, fn) {
  fn();
  count++;
  console.log(`PASS ${name}`);
}
test('US two-inch export is exactly 600 × 600 at 300 DPI', () =>
  assert.deepEqual(outputSize(presets[0]), [600, 600]));
test('Digital presets keep their specified pixel dimensions', () => {
  assert.deepEqual(
    outputSize(presets.find((p) => p.id === 'sg-passport')),
    [400, 514],
  );
  assert.deepEqual(
    outputSize(presets.find((p) => p.id === 'ca-passport')),
    [591, 827],
  );
});
test('Every head requirement fits in its frame and each official preset links to a source', () => {
  for (const p of presets) {
    assert.ok(p.width > 0 && p.height > 0);
    if (p.head)
      assert.ok(
        p.head[0] > 0 && p.head[1] >= p.head[0] && p.head[1] < p.height,
      );
    if (p.id !== 'custom') assert.match(p.source, /^https:\/\//);
  }
});
test('Crop projections round-trip for all presets, portrait/landscape and large rotations', () => {
  for (const p of presets)
    for (const [w, h] of [
      [1200, 1800],
      [2400, 1600],
    ])
      for (const angle of [-160, -32, 0, 45, 90]) {
        const t = { x: 0.43, y: 0.51, zoom: 1.37, angle };
        for (const point of [
          { x: 0, y: 0 },
          { x: w * 0.3, y: h * 0.2 },
          { x: w, y: h },
        ]) {
          const projected = projectPoint(point, t, w, h, ratio(p)),
            restored = inversePoint(projected, t, w, h, ratio(p));
          near(restored.x, point.x);
          near(restored.y, point.y);
        }
      }
});
test('Automatic framing levels the eyes and lands within every preset head range', () => {
  const face = {
    crown: { x: 950, y: 340 },
    chin: { x: 950, y: 920 },
    leftEye: { x: 840, y: 610 },
    rightEye: { x: 1060, y: 610 },
  };
  for (const p of presets)
    for (const angle of [-25, 0, 23]) {
      const tilted = Object.fromEntries(
        Object.entries(face).map(([k, v]) => [k, rotate(v, angle)]),
      );
      const t = autoFrame(tilted, 2200, 2400, p);
      const crown = projectPoint(tilted.crown, t, 2200, 2400, ratio(p)),
        chin = projectPoint(tilted.chin, t, 2200, 2400, ratio(p));
      near(chin.y - crown.y, headRatio(p));
      near((chin.y + crown.y) / 2, 0.45);
      near((chin.x + crown.x) / 2, 0.5);
      const l = projectPoint(tilted.leftEye, t, 2200, 2400, ratio(p)),
        r = projectPoint(tilted.rightEye, t, 2200, 2400, ratio(p));
      near(l.y, r.y);
    }
});
test('Crop checks detect blank edges after zooming out, panning and rotating', () => {
  assert.equal(cropInside(initialTransform, 1000, 1000, 1), true);
  assert.equal(
    cropInside({ ...initialTransform, zoom: 0.8 }, 1000, 1000, 1),
    false,
  );
  assert.equal(
    cropInside({ ...initialTransform, x: 0.7 }, 1000, 1000, 1),
    false,
  );
  assert.equal(
    cropInside({ ...initialTransform, angle: 45 }, 1000, 1000, 1),
    false,
  );
  assert.equal(
    cropInside({ ...initialTransform, angle: 45, zoom: 1.42 }, 1000, 1000, 1),
    true,
  );
});
test('All print-sheet photos stay within 4 × 6 inch physical bounds', () => {
  for (const p of presets) {
    const s = sheetLayout(p.width, p.height);
    assert.ok(s.count > 0);
    assert.ok(s.x >= 0 && s.y >= 0);
    assert.ok(s.x + s.cols * p.width + (s.cols - 1) * s.gap <= 152.4);
    assert.ok(s.y + s.rows * p.height + (s.rows - 1) * s.gap <= 101.6);
  }
  assert.equal(sheetLayout(180, 200).count, 0);
});
test('JPEG metadata is set to 300 DPI without changing compressed image data', () => {
  const original = Uint8Array.from([
    255, 216, 255, 224, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0,
    255, 218, 12, 34, 56, 255, 217,
  ]);
  const result = withJpegDpi(original);
  assert.equal(result[13], 1);
  assert.equal(result[14] * 256 + result[15], 300);
  assert.equal(result[16] * 256 + result[17], 300);
  assert.deepEqual(result.slice(20), original.slice(20));
  assert.equal(original[13], 0);
});
test('JPEGs without a JFIF header receive correct metadata without losing data', () => {
  const bytes = Uint8Array.from([255, 216, 255, 218, 42, 53, 64, 255, 217]),
    out = withJpegDpi(bytes);
  assert.deepEqual(out.slice(20), bytes.slice(2));
  assert.equal(out[14] * 256 + out[15], 300);
});
test('PNG metadata contains one physical-resolution chunk and preserves image payload', () => {
  const bytes = new Uint8Array(
    Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9e0AAAAASUVORK5CYII=',
      'base64',
    ),
  );
  const out = withPngDpi(bytes),
    second = withPngDpi(out);
  assert.deepEqual(out, second);
  const view = new DataView(out.buffer);
  assert.equal(view.getUint32(41), 11811);
  assert.equal(view.getUint32(45), 11811);
  assert.equal(out[49], 1);
  assert.deepEqual(out.slice(54), bytes.slice(33));
});
const workerCode = await readFile(
  new URL('../public/vision-worker.js', import.meta.url),
  'utf8',
);
const requests = [];
const context = {
  self: {
    location: {
      href: 'https://framewell.test/vision-worker.js',
      origin: 'https://framewell.test',
    },
    fetch: async (...args) => {
      requests.push(args);
      return new Response('asset');
    },
  },
  URL,
  Request,
  Response,
  importScripts: () => {},
};
vm.runInNewContext(workerCode, context);
await context.self.fetch('/models/face_landmarker.task');
await context.self.fetch('/vendor/vision/wasm/vision_wasm_internal.wasm');
assert.equal(requests.length, 2);
for (const [url, init] of [
  [
    'https://odml.pa.googleapis.com/v1/log',
    { method: 'POST', body: 'private pixels' },
  ],
  ['/models/face_landmarker.task?photo=private', {}],
  ['/models/face_landmarker.task', { method: 'POST', body: 'private pixels' }],
  ['/api/upload', { method: 'POST', body: 'private pixels' }],
  ['https://evil.test/models/face_landmarker.task', {}],
])
  await assert.rejects(context.self.fetch(url, init), /Only local/);
assert.equal(requests.length, 2);
count++;
console.log(
  'PASS Worker privacy guard allows model reads and blocks uploads, telemetry and external requests',
);
console.log(`${count} tests passed.`);
