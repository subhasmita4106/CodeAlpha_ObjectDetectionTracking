import { useEffect, useRef, useState } from 'react';
import { detect, type Detection } from '../lib/detector';

export function useDetectionLoop(
  video: HTMLVideoElement | null,
  enabled: boolean,
  threshold: number
) {
  const [detections, setDetections] = useState<Detection[]>([]);
  const [fps, setFps] = useState(0);
  const [latency, setLatency] = useState(0);
  const busy = useRef(false);

  useEffect(() => {
    if (!video || !enabled) return;

    let raf = 0;
    let stopped = false;
    let frames = 0;
    let last = performance.now();

    const tick = async () => {
      if (stopped) return;

      if (!busy.current && video.readyState >= 2) {
        busy.current = true;
        const t0 = performance.now();

        try {
          const dets = await detect(
            video,
            video.videoWidth,
            video.videoHeight,
            threshold
          );
          setDetections(dets);
          setLatency(Math.round(performance.now() - t0));
          frames++;
        } catch (err) {
          console.error('[detection] inference failed:', err);
          stopped = true;
        } finally {
          busy.current = false;
        }

        const now = performance.now();
        if (now - last >= 1000) {
          setFps(Math.round((frames * 1000) / (now - last)));
          frames = 0;
          last = now;
        }
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
    };
  }, [video, enabled, threshold]);

  return { detections, fps, latency };
}

// Draw boxes on an overlay canvas that matches the video size.
export function drawDetections(canvas: HTMLCanvasElement, dets: Detection[]) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.lineWidth = 2;
  ctx.font = '14px sans-serif';

  for (const d of dets) {
    const [x1, y1, x2, y2] = d.box;
    ctx.strokeStyle = '#22c55e';
    ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);

    const text = `${d.label} ${(d.score * 100).toFixed(0)}%`;
    const textWidth = ctx.measureText(text).width + 8;

    ctx.fillStyle = '#22c55e';
    ctx.fillRect(x1, y1 - 18, textWidth, 18);

    ctx.fillStyle = '#000';
    ctx.fillText(text, x1 + 4, y1 - 4);
  }
}