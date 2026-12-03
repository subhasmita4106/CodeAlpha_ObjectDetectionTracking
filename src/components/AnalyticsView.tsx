/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Activity, Clock, Cpu } from 'lucide-react';
import type { Detection } from '../lib/detector';

export interface TelemetrySample {
  t: number;
  fps: number;
  latency: number;
}

interface AnalyticsViewProps {
  history: TelemetrySample[];
  current: { fps: number; latency: number };
  detections: Detection[];
  detectionStatus: 'pending' | 'complete' | 'error';
}

const CHART_W = 1000;
const CHART_H = 120;

function toPolyline(values: number[], max: number): string {
  if (values.length < 2) return '';

  const step = CHART_W / (values.length - 1);
  return values
    .map((value, index) => {
      const y = CHART_H - (value / max) * CHART_H;
      return `${(index * step).toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

function average(values: number[]): number {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function formatDuration(totalSec: number): string {
  const minutes = Math.floor(totalSec / 60).toString().padStart(2, '0');
  const seconds = (totalSec % 60).toString().padStart(2, '0');
  return `${minutes}:${seconds}`;
}

function MetricChart({
  title,
  values,
  color,
  emptyText,
}: {
  title: string;
  values: number[];
  color: string;
  emptyText: string;
}) {
  const max = Math.max(1, ...values);

  return (
    <div className="bg-[#171717]/60 border border-outline-variant/60 p-5 rounded-xl">
      <div className="flex justify-between items-center mb-4">
        <h3 className="font-mono text-[10px] text-on-surface-variant font-bold uppercase tracking-wider">
          {title}
        </h3>
        {values.length > 0 && (
          <span className="font-mono text-[10px] text-on-surface-variant">
            peak {Math.max(...values).toFixed(title.includes('(ms)') ? 0 : 1)}
          </span>
        )}
      </div>

      {values.length < 2 ? (
        <div className="h-40 bg-[#070707] rounded flex items-center justify-center px-6 text-center text-xs text-on-surface-variant">
          {emptyText}
        </div>
      ) : (
        <svg
          viewBox={`0 0 ${CHART_W} ${CHART_H}`}
          preserveAspectRatio="none"
          className="w-full h-40 bg-[#070707] rounded"
        >
          <polyline
            points={toPolyline(values, max)}
            fill="none"
            stroke={color}
            strokeWidth="2.5"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      )}
    </div>
  );
}

export default function AnalyticsView({
  history,
  current,
  detections,
  detectionStatus,
}: AnalyticsViewProps) {
  const fpsValues = history.filter((sample) => sample.fps > 0).map((sample) => sample.fps);
  const latencyValues = history
    .filter((sample) => sample.latency > 0)
    .map((sample) => sample.latency);

  const averageFps = average(fpsValues);
  const averageLatency = average(latencyValues);
  const peakLatency = latencyValues.length ? Math.max(...latencyValues) : 0;

  const durationSec =
    history.length > 1
      ? Math.round((history[history.length - 1].t - history[0].t) / 1000)
      : 0;

  const classCounts = new Map<string, number>();
  for (const detection of detections) {
    classCounts.set(detection.label, (classCounts.get(detection.label) ?? 0) + 1);
  }

  const classes = [...classCounts.entries()].sort((a, b) => b[1] - a[1]);
  const maxClassCount = Math.max(1, ...classes.map(([, count]) => count));

  return (
    <div className="flex-grow p-4 md:p-6 space-y-6 overflow-y-auto no-scrollbar select-none">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-primary">Session Performance</h2>
        <p className="text-xs font-mono text-on-surface-variant mt-1">
          Measurements and detections from this browser session. Nothing is sent to a server.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface-container-low p-4 rounded-xl border border-outline-variant border-l-4 border-l-primary">
          <p className="font-mono text-[9px] text-on-surface-variant font-bold uppercase tracking-wider mb-2">
            Latest FPS
          </p>
          <p className="font-mono text-lg font-bold text-primary">
            {current.fps > 0 ? current.fps.toFixed(1) : '—'}
          </p>
        </div>

        <div className="bg-surface-container-low p-4 rounded-xl border border-outline-variant">
          <p className="font-mono text-[9px] text-on-surface-variant font-bold uppercase tracking-wider mb-2">
            Average FPS
          </p>
          <p className="font-mono text-lg font-bold text-on-surface">
            {fpsValues.length ? averageFps.toFixed(1) : '—'}
          </p>
        </div>

        <div className="bg-surface-container-low p-4 rounded-xl border border-outline-variant">
          <p className="font-mono text-[9px] text-on-surface-variant font-bold uppercase tracking-wider mb-2">
            Latest Latency
          </p>
          <p className="font-mono text-lg font-bold text-on-surface">
            {current.latency > 0 ? `${current.latency} ms` : '—'}
          </p>
        </div>

        <div className="bg-surface-container-low p-4 rounded-xl border border-outline-variant">
          <p className="font-mono text-[9px] text-on-surface-variant font-bold uppercase tracking-wider mb-2">
            Average Latency
          </p>
          <p className="font-mono text-lg font-bold text-secondary">
            {latencyValues.length ? `${averageLatency.toFixed(0)} ms` : '—'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <MetricChart
          title="Frames per second"
          values={fpsValues}
          color="#00daf3"
          emptyText="Run the webcam for at least two samples to plot FPS."
        />
        <MetricChart
          title="Inference latency (ms)"
          values={latencyValues}
          color="#ffdf9e"
          emptyText="At least two latency samples are needed to plot a chart."
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-surface-container-low border border-outline-variant p-5 rounded-xl">
          <h3 className="font-mono text-[9px] text-on-surface-variant font-bold uppercase tracking-wider mb-4 flex items-center gap-2">
            <Activity className="w-3.5 h-3.5" />
            Latest processed frame
          </h3>

          {detectionStatus === 'pending' && (
            <p className="text-xs text-on-surface-variant">Waiting for a detection result.</p>
          )}
          {detectionStatus === 'error' && (
            <p className="text-xs text-red-400">Inference failed. Check Live Monitor for the error.</p>
          )}
          {detectionStatus === 'complete' && detections.length === 0 && (
            <p className="text-xs text-on-surface-variant">
              No COCO objects were found above the confidence threshold.
            </p>
          )}
          {detectionStatus === 'complete' && detections.length > 0 && (
            <>
              <p className="text-xs text-on-surface-variant mb-4">
                {detections.length} detection{detections.length === 1 ? '' : 's'} in the most recent
                processed frame.
              </p>

              <div className="space-y-4">
                {classes.map(([label, count]) => (
                  <div key={label} className="space-y-1">
                    <div className="flex justify-between text-[11px] font-mono font-bold">
                      <span className="uppercase">{label}</span>
                      <span className="text-primary">{count}</span>
                    </div>
                    <div className="h-1.5 bg-surface-container-highest rounded-full overflow-hidden">
                      <div
                        className="h-full bg-primary/70"
                        style={{ width: `${(count / maxClassCount) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="bg-surface-container-low border border-outline-variant p-5 rounded-xl space-y-4">
          <h3 className="font-mono text-[9px] text-on-surface-variant font-bold uppercase tracking-wider flex items-center gap-2">
            <Cpu className="w-3.5 h-3.5" />
            Model and session
          </h3>

          <div className="flex justify-between text-xs">
            <span className="text-on-surface-variant">Network</span>
            <span className="font-mono text-on-surface">YOLOv8n (ONNX)</span>
          </div>
          <div className="flex justify-between text-xs">
            <span className="text-on-surface-variant">Input size</span>
            <span className="font-mono text-on-surface">640 × 640</span>
          </div>
          <div className="flex justify-between text-xs">
            <span className="text-on-surface-variant">Runtime</span>
            <span className="font-mono text-on-surface">ONNX Runtime Web</span>
          </div>
          <div className="flex justify-between text-xs">
            <span className="text-on-surface-variant">Classes</span>
            <span className="font-mono text-on-surface">COCO 80</span>
          </div>

          <div className="border-t border-outline-variant/50 pt-3 flex justify-between text-xs">
            <span className="text-on-surface-variant flex items-center gap-2">
              <Clock className="w-3.5 h-3.5" />
              Recorded sample span
            </span>
            <span className="font-mono text-on-surface">
              {formatDuration(durationSec)} ({history.length} samples)
            </span>
          </div>

          <div className="flex justify-between text-xs">
            <span className="text-on-surface-variant">Peak measured latency</span>
            <span className="font-mono text-on-surface">
              {peakLatency > 0 ? `${peakLatency.toFixed(0)} ms` : '—'}
            </span>
          </div>

          <p className="text-[11px] text-on-surface-variant leading-relaxed">
            FPS and latency are measured by the application. Browser APIs do not provide the GPU
            temperature or VRAM readings shown in the original mock dashboard.
          </p>
        </div>
      </div>
    </div>
  );
}