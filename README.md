# Framewell

Framewell crops and sizes passport, visa and ID photos in the browser. Framing checks cannot certify acceptance.

[Try Framewell](https://framewell.chaudharyharsh.workers.dev/)

## Technology

React 19 and TypeScript provide the editor UI, with Tailwind CSS and shadcn/ui components. Vinext and Vite build the application for Cloudflare Workers. MediaPipe Tasks Vision runs face landmarks and person segmentation through WebAssembly in a Web Worker. HTML Canvas handles cropping, background compositing, image downloads and print sheets. Fonts, models and the vision runtime are served with the application.

## Run

Node 22.13+ is required.

```sh
npm ci
npm run dev
```

## Check and build

```sh
npm run build
npm run lint
npm run test
npx tsc --noEmit
```

## Deploy to Cloudflare Workers

Cloudflare Workers Builds deploys pushes to `main` to the existing `framewell` Worker. The build runs `npm test && npm run build`. On success, `npm run deploy:built` publishes the generated Worker and static assets. Preview builds are disabled.

To deploy manually from a local checkout, run the following commands.

```sh
npx wrangler login
npm run deploy
```

`wrangler.jsonc` contains the Worker name and compatibility settings. Change the name if you want to deploy a separate Worker. The build generates `dist/server/wrangler.json`, which the deployment script uses. Cloudflare assigns the deployed application a `workers.dev` URL; no custom domain, database or object storage is required. Credentials and generated build output are not committed.

## What is included

- Nine official document presets across seven countries, plus custom photo and head dimensions. Every official preset carries a source link and document-specific limitations. Digital submission presets are distinct from printed-photo presets.
- JPG, PNG and WebP file selection or drag-and-drop, with EXIF orientation handled on decode.
- Face-landmark-based crop and eye-line straightening, manual rotation and panning, keyboard positioning, zoom and editable crown/chin measurements.
- Local person segmentation with original, white, grey, cream, blue and custom backgrounds. No face retouching.
- JPEG and PNG downloads, document-specific pixel dimensions, JPEG size caps, and 4 × 6 inch sheets with cut marks and 300-DPI metadata.
- Blank-edge detection, low-resolution guidance, manual fallback, model-loading cancellation and accessible responsive controls.

## Architecture and privacy

The React client lives in `app/page.tsx`. `lib/presets.ts` stores the dated source catalogue; `lib/geometry.ts` contains coordinate transforms; `lib/export.ts` builds image files. The original photo remains separate from the cutout and crop transforms.

`lib/vision.ts` communicates with the dedicated classic worker in `public/vision-worker.js`. MediaPipe Tasks Vision 1.0.1 and its WASM files are served from `public/vendor/vision`; models are served from `public/models`. A worker fetch guard permits only same-origin GET/HEAD requests for exact model/engine asset paths, blocking external library telemetry and all outbound image requests. There are no image endpoints, analytics integrations or photo persistence. Cloudflare Workers serves the application and its static assets; photo processing runs in the visitor's browser.

Models are loaded on demand. There is no claim of offline-first support: loading the website and its models requires a network connection. Current browsers with Workers, ImageBitmap, WebAssembly and OffscreenCanvas/WebGL are required for automatic processing; manual editing and export can still be used if model execution fails.

## Limits

Crown position is extrapolated from a face mesh and is an estimate, not a direct hair or anatomical-crown measurement. Users can override it. Only a single detected face is auto-framed. Hair segmentation is approximate, so edge inspection is necessary. Images are normalised to a maximum 4096-pixel longest edge. Unsupported HEIC files must be converted first.

No check certifies identity, expression, lighting, image age or government acceptance. Some authorities prohibit background changes, require approved photographers, or require professional prints. Canada and France passport/ID presets explicitly serve as framing references. The US passport preset is for paper applications, not online renewal. Source review date is in `lib/presets.ts`; requirements are not updated automatically.

## Export sizes

| Preset | Single photo | Pixels | Copies on a 4 × 6 inch sheet |
| --- | --- | --- | --- |
| US passport | 2 × 2 inches | 600 × 600 | 2 |
| Canada passport | 50 × 70 mm | 591 × 827 | 2 |
| UK and Australia passports, France ID and visa | 35 × 45 mm | 413 × 531 | 8 |
| US visa and India e-Visa | Digital JPG | 600 × 600 | — |
| Singapore passport / ID | Digital JPG or PNG | 400 × 514 | — |

Physical sizes are rounded to the nearest pixel at 300 dpi, within 0.043 mm per axis. Sheets are 1800 × 1200 pixels with at least 3 mm of nominal margin and 2 mm gaps. Print on 4 × 6 inch paper in landscape at 100% with automatic resizing and borderless enlargement disabled. Measure between the cut marks to check a particular printer. Some labs apply scaling regardless of the file metadata.

## Validation

`npm test` checks crop geometry, head guides, custom dimensions, sheet layout, file limits and physical-resolution metadata. The export tests use a simulated browser encoder and record canvas operations. For browser verification, download each permitted format, inspect its pixel size and density, and measure the repeated images on the decoded sheets. Use consented portraits to evaluate face detection and mask quality separately.

## Third-party assets

Geist and Geist Mono are distributed under the SIL Open Font License. Their license notices are included in `public/fonts/Geist-OFL.txt` and `public/fonts/GeistMono-OFL.txt`.

MediaPipe Tasks Vision is Apache-2.0 licensed. See `public/vendor/vision/LICENSE` and the package metadata. Model origins:

- https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task
- https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite

Model documentation: https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker and https://ai.google.dev/edge/mediapipe/solutions/vision/image_segmenter
