import assert from 'node:assert/strict';
import { resolveObjectURL } from 'node:buffer';
import { crc32 } from 'node:zlib';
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
const { presets, ratio, headRatio, outputSize, customPreset, defaultCustom } =
  await import(pathToFileURL(join(dir, 'presets.mjs')));
const {
  autoFrame,
  rotate,
  projectPoint,
  inversePoint,
  cropInside,
  initialTransform,
  sheetLayout,
} = await import(pathToFileURL(join(dir, 'geometry.mjs')));
const { exportPhoto, withJpegDpi, withPngDpi } = await import(
  pathToFileURL(join(dir, 'export.mjs'))
);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, `${a} != ${b}`);
let count = 0;
async function test(name, fn) {
  await fn();
  count++;
  console.log(`PASS ${name}`);
}
const byId = (id) => presets.find((p) => p.id === id);
await test('Printed dimensions are rounded to the nearest pixel at 300 DPI', () => {
  assert.deepEqual(outputSize(byId('us-passport')), [600, 600]);
  assert.deepEqual(outputSize(byId('ca-passport')), [591, 827]);
  assert.deepEqual(outputSize(byId('uk-passport')), [413, 531]);
  for (const p of presets.filter((p) => !p.digitalOnly)) {
    const [w, h] = outputSize(p);
    assert.ok(Math.abs(w - (p.width * 300) / 25.4) <= 0.5);
    assert.ok(Math.abs(h - (p.height * 300) / 25.4) <= 0.5);
    near(ratio(p), w / h);
  }
});
await test('Decimal custom sizes update the raster, framing and sheet together', () => {
  const fields = { ...defaultCustom, width: '41', height: '51.3' };
  const p = customPreset(fields);
  assert.deepEqual(outputSize(p), [484, 606]);
  near(ratio(p), 484 / 606);
  near(headRatio(p), 31.5 / 51.3);
  assert.equal(sheetLayout(p.width, p.height).count, 3);
  for (const invalid of [
    { width: '' },
    { width: '0.5' },
    { height: '101' },
    { min: '35' },
    { max: '52' },
    { max: '0' },
  ])
    assert.equal(typeof customPreset({ ...fields, ...invalid }), 'string');
});
await test('Digital presets keep their specified pixel dimensions', () => {
  assert.deepEqual(outputSize(byId('sg-passport')), [400, 514]);
  assert.deepEqual(outputSize(byId('in-evisa')), [600, 600]);
  assert.deepEqual(outputSize(byId('us-visa')), [600, 600]);
});
await test('Every head requirement fits in its frame and each official preset links to a source', () => {
  for (const p of presets) {
    assert.ok(p.width > 0 && p.height > 0);
    if (p.head)
      assert.ok(
        p.head[0] > 0 && p.head[1] >= p.head[0] && p.head[1] < p.height,
      );
    if (p.id !== 'custom') assert.match(p.source, /^https:\/\//);
  }
});
await test('Crop projections round-trip for all presets, portrait/landscape and large rotations', () => {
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
await test('Automatic framing levels the eyes and lands within every preset head range', () => {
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
await test('Tall custom head guides keep the crown and chin in the image', () => {
  const p = { ...byId('custom'), head: [42, 44] };
  const face = {
    crown: { x: 500, y: 100 },
    chin: { x: 500, y: 900 },
    leftEye: { x: 400, y: 450 },
    rightEye: { x: 600, y: 450 },
  };
  const t = autoFrame(face, 1000, 1000, p);
  const top = projectPoint(face.crown, t, 1000, 1000, ratio(p)).y;
  const bottom = projectPoint(face.chin, t, 1000, 1000, ratio(p)).y;
  assert.ok(top > 0 && bottom < 1);
  near(bottom - top, headRatio(p));
});
await test('Crop checks detect blank edges after zooming out, panning and rotating', () => {
  assert.equal(cropInside(initialTransform, 1000, 1000, 1), true);
  assert.equal(
    cropInside({ ...initialTransform, x: 0.504 }, 100, 100, 1),
    false,
  );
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
await test('All print-sheet photos stay within 4 × 6 inch physical bounds', () => {
  assert.equal(sheetLayout(50.8, 50.8).count, 2);
  assert.equal(sheetLayout(35, 45).count, 8);
  assert.equal(sheetLayout(50, 70).count, 2);
  for (const p of presets.filter((p) => !p.digitalOnly)) {
    const s = sheetLayout(p.width, p.height);
    assert.ok(s.count > 0);
    assert.ok(s.x >= 0 && s.y >= 0);
    assert.ok(s.x + s.cols * p.width + (s.cols - 1) * s.gap <= 152.4);
    assert.ok(s.y + s.rows * p.height + (s.rows - 1) * s.gap <= 101.6);
  }
  assert.equal(sheetLayout(180, 200).count, 0);
});
await test('JPEG metadata is set to 300 DPI without changing compressed image data', () => {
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
await test('JPEGs without a JFIF header receive correct metadata without losing data', () => {
  const bytes = Uint8Array.from([255, 216, 255, 218, 42, 53, 64, 255, 217]),
    out = withJpegDpi(bytes);
  assert.deepEqual(out.slice(20), bytes.slice(2));
  assert.equal(out[14] * 256 + out[15], 300);
});
const pngFixture = new Uint8Array(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9e0AAAAASUVORK5CYII=',
    'base64',
  ),
);
await test('PNG metadata contains one physical-resolution chunk and preserves image payload', () => {
  const bytes = pngFixture;
  const out = withPngDpi(bytes),
    second = withPngDpi(out);
  assert.deepEqual(out, second);
  const view = new DataView(out.buffer);
  assert.equal(view.getUint32(41), 11811);
  assert.equal(view.getUint32(45), 11811);
  assert.equal(out[49], 1);
  assert.equal(view.getUint32(50), crc32(out.subarray(37, 50)));
  assert.deepEqual(out.slice(54), bytes.slice(33));
});
// Exercise the download path in Node. Record the actual canvas commands and
// simulate the browser's encoder so byte-limit boundary cases are repeatable.
async function download(
  preset,
  { sheet = false, format = 'jpeg', size = () => 20000 } = {},
) {
  const canvases = [];
  let blob;
  const noop = () => {};
  const anchor = {
    click() {
      blob = resolveObjectURL(this.href);
    },
    remove: noop,
  };
  const originalTimeout = globalThis.setTimeout;
  globalThis.setTimeout = (fn) => fn();
  const fakeDocument = {
    body: { appendChild: noop },
    createElement(tag) {
      if (tag === 'a') return anchor;
      assert.equal(tag, 'canvas');
      const canvas = {
        copies: [],
        marks: [],
        getContext() {
          return this;
        },
        clearRect: noop,
        fillRect: noop,
        save: noop,
        restore: noop,
        translate: noop,
        rotate: noop,
        scale: noop,
        beginPath: noop,
        stroke: noop,
        moveTo: noop,
        lineTo(x, y) {
          this.marks.push([x, y]);
        },
        drawImage(...args) {
          this.copies.push(args);
        },
        toBlob(callback, type, quality) {
          assert.equal(this, canvases[sheet ? 1 : 0]);
          assert.equal(type, 'image/' + format);
          if (type === 'image/png') return callback(new Blob([pngFixture]));
          const bytes = new Uint8Array(size(quality));
          bytes.set([255, 216, 255, 218]); // No JFIF header yet.
          callback(new Blob([bytes]));
        },
      };
      canvases.push(canvas);
      return canvas;
    },
  };
  globalThis.document = fakeDocument;
  try {
    const photo = { width: 1500, height: 2000 };
    await exportPhoto({
      photo,
      source: photo,
      transform: initialTransform,
      preset,
      background: '#fff',
      format,
      sheet,
    });
    assert.equal(blob.type, 'image/' + format);
    return {
      single: canvases[0],
      page: canvases[1],
      blob,
      name: anchor.download,
    };
  } finally {
    delete globalThis.document;
    globalThis.setTimeout = originalTimeout;
  }
}
await test('Every single-photo download uses the requested canvas dimensions and format', async () => {
  for (const p of presets) {
    const { single, page, blob, name } = await download(p);
    assert.deepEqual([single.width, single.height], outputSize(p));
    assert.equal(page, undefined);
    assert.equal(name, `framewell-${p.id}.jpg`);
    const header = new DataView(await blob.arrayBuffer());
    assert.equal(header.getUint8(13), 1);
    assert.equal(header.getUint16(14), 300);
    assert.equal(header.getUint16(16), 300);
  }
  const png = await download(byId('sg-passport'), { format: 'png' });
  assert.equal(png.name, 'framewell-sg-passport.png');
  assert.deepEqual(
    new Uint8Array(await png.blob.arrayBuffer()),
    withPngDpi(pngFixture),
  );
});
await test('Sheets copy whole pixels at 1:1 with cut marks aligned to all four corners', async () => {
  for (const p of presets.filter((p) => !p.digitalOnly)) {
    const { single, page, name } = await download(p, { sheet: true });
    assert.equal(name, `framewell-${p.id}-4x6-sheet.jpg`);
    assert.deepEqual([page.width, page.height], [1800, 1200]);
    const [w, h] = outputSize(p);
    assert.deepEqual([single.width, single.height], [w, h]);
    const layout = sheetLayout(p.width, p.height);
    assert.equal(page.copies.length, layout.count);
    assert.equal(page.marks.length, layout.count * 8);
    for (const [i, [source, x, y, ...rescale]] of page.copies.entries()) {
      assert.equal(source, single);
      assert.equal(rescale.length, 0);
      const col = i % layout.cols,
        row = Math.floor(i / layout.cols);
      assert.equal(
        x,
        Math.round(((layout.x + col * (p.width + 2)) * 300) / 25.4),
      );
      assert.equal(
        y,
        Math.round(((layout.y + row * (p.height + 2)) * 300) / 25.4),
      );
      assert.ok(x >= 10 && y >= 10 && x + w + 10 <= 1800 && y + h + 10 <= 1200);
      assert.deepEqual(page.marks.slice(i * 8, i * 8 + 8), [
        [x - 10, y],
        [x, y - 10],
        [x + w + 10, y],
        [x + w, y - 10],
        [x - 10, y + h],
        [x, y + h + 10],
        [x + w + 10, y + h],
        [x + w, y + h + 10],
      ]);
    }
  }
});
await test('Invalid dimensions, digital sheets and forbidden PNGs are rejected', async () => {
  for (const id of ['sg-passport', 'in-evisa', 'us-visa'])
    await assert.rejects(download(byId(id), { sheet: true }), /digital preset/);
  for (const id of ['in-evisa', 'us-visa'])
    await assert.rejects(download(byId(id), { format: 'png' }), /JPG/);
  await assert.rejects(
    download({ ...byId('custom'), height: 0 }),
    /dimensions/,
  );
  await assert.rejects(
    download({ ...byId('custom'), height: 100 }, { sheet: true }),
    /too large/,
  );
});
await test('JPEG limits include metadata and preserve pixel dimensions when quality changes', async () => {
  const visa = byId('us-visa');
  const capped = await download(visa, {
    size: (q) => 230982 + Math.round(10000 * q),
  });
  assert.equal(capped.blob.size, 240000);
  assert.deepEqual([capped.single.width, capped.single.height], [600, 600]);
  // Only quality 0.97 fits. Jumping straight from 0.95 to 1 misses it.
  const range = { ...byId('in-evisa'), maxKB: 11 };
  const raised = await download(range, {
    size: (q) => (q < 0.97 ? 9500 : q > 0.97 ? 12000 : 10222),
  });
  assert.equal(raised.blob.size, 10240);
  await assert.rejects(download(range, { size: () => 10221 }), /minimum/);
  await assert.rejects(download(visa, { size: () => 239983 }), /exceeds/);
  await assert.rejects(
    download({ ...byId('sg-passport'), maxKB: 0.08 }, { format: 'png' }),
    /exceeds/,
  );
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
