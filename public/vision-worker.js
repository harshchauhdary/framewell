/* MediaPipe inference stays in a dedicated worker. No user data is sent over the network. */
// Enforce read-only, same-origin model requests, including for bundled library
// code. MediaPipe's optional usage logger cannot contact its external endpoint.
const fetchLocalAsset = self.fetch.bind(self);
self.fetch = (input, init) => {
  const url = new URL(
    input instanceof Request ? input.url : input,
    self.location.href,
  );
  const method = (
    init?.method ?? (input instanceof Request ? input.method : 'GET')
  ).toUpperCase();
  if (
    url.origin !== self.location.origin ||
    url.search ||
    !['GET', 'HEAD'].includes(method) ||
    init?.body ||
    !(
      /^\/models\/(face_landmarker\.task|selfie_segmenter\.tflite)$/.test(
        url.pathname,
      ) || /^\/vendor\/vision\/wasm\/[a-z_]+\.(js|wasm)$/.test(url.pathname)
    )
  ) {
    return Promise.reject(
      new Error('Only local, read-only model requests are allowed.'),
    );
  }
  return fetchLocalAsset(input, init);
};
importScripts('/vendor/vision/vision_bundle.js');
let fileset, detector, segmenter;
async function runtime() {
  fileset ??= await Vision.FilesetResolver.forVisionTasks(
    '/vendor/vision/wasm',
  );
  return fileset;
}
self.onmessage = async ({ data }) => {
  const { id, kind, bitmap } = data;
  try {
    const wasm = await runtime();
    if (kind === 'detect') {
      detector ??= await Vision.FaceLandmarker.createFromOptions(wasm, {
        baseOptions: {
          modelAssetPath: '/models/face_landmarker.task',
          delegate: 'CPU',
        },
        canvas: new OffscreenCanvas(1, 1),
        runningMode: 'IMAGE',
        numFaces: 2,
        minFaceDetectionConfidence: 0.5,
        minFacePresenceConfidence: 0.5,
        outputFaceBlendshapes: false,
        outputFacialTransformationMatrixes: false,
      });
      const result = detector.detect(bitmap);
      self.postMessage({
        id,
        count: result.faceLandmarks.length,
        landmarks: result.faceLandmarks[0] ?? null,
      });
    } else if (kind === 'segment') {
      segmenter ??= await Vision.ImageSegmenter.createFromOptions(wasm, {
        baseOptions: {
          modelAssetPath: '/models/selfie_segmenter.tflite',
          delegate: 'CPU',
        },
        canvas: new OffscreenCanvas(1, 1),
        runningMode: 'IMAGE',
        outputConfidenceMasks: true,
        outputCategoryMask: false,
      });
      const result = segmenter.segment(bitmap);
      try {
        const masks = result.confidenceMasks;
        if (!masks?.length) throw new Error('The model returned no mask.');
        const mask = masks[masks.length === 1 ? 0 : 1];
        const values = new Float32Array(mask.getAsFloat32Array());
        self.postMessage(
          { id, values, width: mask.width, height: mask.height },
          [values.buffer],
        );
      } finally {
        result.close();
      }
    } else throw new Error('Unknown operation.');
  } catch (error) {
    self.postMessage({
      id,
      error:
        error instanceof Error ? error.message : 'Image processing failed.',
    });
  } finally {
    bitmap.close();
  }
};
