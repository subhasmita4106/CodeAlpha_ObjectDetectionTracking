/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Clock, Layers } from 'lucide-react';
import type { Detection } from '../lib/detector';

export type DetectionStatus = 'pending' | 'complete' | 'error';

export interface GalleryItem {
  id: string;
  url: string;
  time: string;
  sourceName: string;
  kind: 'upload' | 'snapshot';
  detections: Detection[];
  status: DetectionStatus;
}

interface GalleryViewProps {
  items: GalleryItem[];
  onOpen: (item: GalleryItem) => void;
}

export default function GalleryView({ items, onOpen }: GalleryViewProps) {
  return (
    <div className="flex-1 p-4 md:p-6 space-y-6 overflow-y-auto no-scrollbar select-none">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-on-surface">Session Gallery</h2>
        <p className="text-xs font-mono text-on-surface-variant mt-1">
          Uploaded images and frame snapshots from this browser session.
        </p>
      </div>

      <div className="rounded-lg border border-outline-variant bg-surface-container-low p-4 text-xs text-on-surface-variant">
        Gallery items are held in memory only and are cleared when the page is reloaded. This is not a
        persistent archive.
      </div>

      {items.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-12 text-center border-2 border-dashed border-outline-variant rounded-xl bg-surface-container-lowest">
          <Layers className="w-10 h-10 text-on-surface-variant mb-3" />
          <p className="text-sm font-semibold text-on-surface-variant">No gallery items yet</p>
          <span className="text-xs text-on-surface-variant/60 mt-1">
            Upload an image in Settings or save a frame from Live Monitor.
          </span>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {items.map((item) => {
            const counts = new Map<string, number>();

            for (const detection of item.detections) {
              counts.set(detection.label, (counts.get(detection.label) ?? 0) + 1);
            }

            const summary = [...counts.entries()]
              .sort((a, b) => b[1] - a[1])
              .map(([label, count]) => `${label} × ${count}`)
              .join(', ');

            return (
              <div
                key={item.id}
                className="bg-surface-container-low border border-outline-variant rounded-xl overflow-hidden"
              >
                <div className="relative h-44 bg-surface-container overflow-hidden">
                  <img
                    src={item.url}
                    alt={item.sourceName}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-3 left-3 px-2 py-0.5 bg-primary text-[#001f24] font-mono text-[9px] font-black rounded uppercase">
                    {item.kind === 'snapshot' ? 'Snapshot' : 'Upload'}
                  </span>
                </div>

                <div className="p-4 space-y-3">
                  <div>
                    <p className="text-sm font-semibold text-on-surface truncate">{item.sourceName}</p>
                    <p className="font-mono text-[10px] text-on-surface-variant flex items-center gap-1.5 mt-1">
                      <Clock className="w-3 h-3" />
                      {item.time}
                    </p>
                  </div>

                  <div className="text-xs text-on-surface-variant">
                    {item.status === 'pending' && 'Detection pending'}
                    {item.status === 'error' && 'Detection failed'}
                    {item.status === 'complete' && item.detections.length === 0 &&
                      'No COCO objects above the confidence threshold'}
                    {item.status === 'complete' && item.detections.length > 0 &&
                      `${item.detections.length} detection${item.detections.length === 1 ? '' : 's'}: ${summary}`}
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpen(item)}
                    className="w-full py-2 bg-surface-container text-on-surface hover:text-[#001f24] hover:bg-primary transition-all font-mono text-[10px] tracking-widest border border-outline-variant rounded font-bold"
                  >
                    OPEN IN MONITOR
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}