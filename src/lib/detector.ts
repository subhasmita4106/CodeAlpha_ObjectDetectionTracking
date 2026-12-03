import * as ort from 'onnxruntime-web';

const INPUT_SIZE = 640;

export const COCO_CLASSES = [
  'person','bicycle','car','motorcycle','airplane','bus','train','truck','boat',
  'traffic light','fire hydrant','stop sign','parking meter','bench','bird','cat',
  'dog','horse','sheep','cow','elephant','bear','zebra','giraffe','backpack',
  'umbrella','handbag','tie','suitcase','frisbee','skis','snowboard','sports ball',
  'kite','baseball bat','baseball glove','skateboard','surfboard','tennis racket',
  'bottle','wine glass','cup','fork','knife','spoon','bowl','banana','apple',
  'sandwich','orange','broccoli','carrot','hot dog','pizza','donut','cake','chair',
  'couch','potted plant','bed','dining table','toilet','tv','laptop','mouse',
  'remote','keyboard','cell phone','microwave','oven','toaster','sink',
  'refrigerator','book','clock','vase','scissors','teddy bear','hair drier','toothbrush',
];

export interface Detection {
  label: string;
  classId: number;
  score: number;
  box: [number, number, number, number]; // [x1, y1, x2, y2] in source pixels
}

let sessionPromise: Promise<ort.InferenceSession> | null = null;

export function loadModel(url = '/models/yolov8n.onnx') {
  if (!sessionPromise) {
    sessionPromise = ort.InferenceSession.create(url, {
      executionProviders: ['webgpu', 'wasm'], // falls back to CPU if WebGPU is unavailable
      graphOptimizationLevel: 'all',
    });
  }
  return sessionPromise;
}

// Letterbox the source into 640x640, then convert to a CHW float tensor in [0, 1]
function preprocess(source: CanvasImageSource, w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = INPUT_SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

  const scale = Math.min(INPUT_SIZE / w, INPUT_SIZE / h);
  const nw = Math.round(w * scale);
  const nh = Math.round(h * scale);
  const padX = (INPUT_SIZE - nw) / 2;
  const padY = (INPUT_SIZE - nh) / 2;

  ctx.fillStyle = 'rgb(114,114,114)';
  ctx.fillRect(0, 0, INPUT_SIZE, INPUT_SIZE);
  ctx.drawImage(source, padX, padY, nw, nh);

  const { data } = ctx.getImageData(0, 0, INPUT_SIZE, INPUT_SIZE);
  const area = INPUT_SIZE * INPUT_SIZE;
  const input = new Float32Array(3 * area);
  for (let i = 0; i < area; i++) {
    input[i] = data[i * 4] / 255;
    input[area + i] = data[i * 4 + 1] / 255;
    input[2 * area + i] = data[i * 4 + 2] / 255;
  }

  return {
    tensor: new ort.Tensor('float32', input, [1, 3, INPUT_SIZE, INPUT_SIZE]),
    scale,
    padX,
    padY,
  };
}

function iou(a: number[], b: number[]) {
  const x1 = Math.max(a[0], b[0]);
  const y1 = Math.max(a[1], b[1]);
  const x2 = Math.min(a[2], b[2]);
  const y2 = Math.min(a[3], b[3]);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const areaA = (a[2] - a[0]) * (a[3] - a[1]);
  const areaB = (b[2] - b[0]) * (b[3] - b[1]);
  return inter / (areaA + areaB - inter + 1e-6);
}

// Non-maximum suppression, per class
function nms(dets: Detection[], threshold: number) {
  const sorted = [...dets].sort((a, b) => b.score - a.score);
  const keep: Detection[] = [];
  for (const d of sorted) {
    const suppressed = keep.some(
      k => k.classId === d.classId && iou(k.box, d.box) > threshold
    );
    if (!suppressed) keep.push(d);
  }
  return keep;
}

export async function detect(
  source: CanvasImageSource,
  width: number,
  height: number,
  scoreThreshold = 0.5,
  iouThreshold = 0.45
): Promise<Detection[]> {
  const session = await loadModel();
  const { tensor, scale, padX, padY } = preprocess(source, width, height);
  const outputs = await session.run({ [session.inputNames[0]]: tensor });
  const out = outputs[session.outputNames[0]];
  const data = out.data as Float32Array;
  const [, numAttrs, numAnchors] = out.dims as number[]; // YOLOv8 output: [1, 84, 8400]
  const numClasses = numAttrs - 4;

  const candidates: Detection[] = [];
  for (let a = 0; a < numAnchors; a++) {
    let bestClass = -1;
    let bestScore = 0;
    for (let c = 0; c < numClasses; c++) {
      const s = data[(4 + c) * numAnchors + a];
      if (s > bestScore) {
        bestScore = s;
        bestClass = c;
      }
    }
    if (bestScore < scoreThreshold) continue;

    const cx = data[a];
    const cy = data[numAnchors + a];
    const bw = data[2 * numAnchors + a];
    const bh = data[3 * numAnchors + a];

    // Undo letterbox padding and scaling to get source-image pixels
    const x1 = Math.max(0, Math.min(width, (cx - bw / 2 - padX) / scale));
    const y1 = Math.max(0, Math.min(height, (cy - bh / 2 - padY) / scale));
    const x2 = Math.max(0, Math.min(width, (cx + bw / 2 - padX) / scale));
    const y2 = Math.max(0, Math.min(height, (cy + bh / 2 - padY) / scale));

    candidates.push({
      label: COCO_CLASSES[bestClass],
      classId: bestClass,
      score: bestScore,
      box: [x1, y1, x2, y2],
    });
  }

  return nms(candidates, iouThreshold);
}