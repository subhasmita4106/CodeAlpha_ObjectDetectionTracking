/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { ZoomIn, Camera, Video, Info, Pause, Play, Eye, EyeOff } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useDetectionLoop } from '../hooks/useDetectionLoop';
import { detect, type Detection } from '../lib/detector';

type DetectionStatus = 'pending' | 'complete' | 'error';

interface MonitorViewProps {
  zoom: number;
  setZoom: (v: number) => void;
  isFeedPaused: boolean;
  setIsFeedPaused: (paused: boolean) => void;
  activeStreamName: string;
  activeStreamId: 'webcam' | 'local' | 'ip_camera';
  uploadedUrl: string;
  confidenceThreshold: number;
  onTelemetry: (t: { fps: number; latency: number }) => void;
  onDetections: (detections: Detection[], status: DetectionStatus) => void;
  onSnapshot: (snapshot: {
    url: string;
    sourceName: string;
    detections: Detection[];
  }) => void;
}

interface Dims {
  w: number;
  h: number;
}

function fitRect(cw: number, ch: number, sw: number, sh: number) {
  if (!cw || !ch || !sw || !sh) return null;
  const scale = Math.min(cw / sw, ch / sh);
  return {
    scale,
    ox: (cw - sw * scale) / 2,
    oy: (ch - sh * scale) / 2,
  };
}

export default function MonitorView({
  zoom,
  setZoom,
  isFeedPaused,
  setIsFeedPaused,
  activeStreamName,
  activeStreamId,
  uploadedUrl,
  confidenceThreshold,
  onTelemetry,
  onDetections,
  onSnapshot,
}: MonitorViewProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const [panel, setPanel] = useState<Dims>({ w: 0, h: 0 });
  const [videoDims, setVideoDims] = useState<Dims>({ w: 0, h: 0 });
  const [imgDims, setImgDims] = useState<Dims>({ w: 0, h: 0 });
  const [cameraReady, setCameraReady] = useState(false);
  const [error, setError] = useState('');
  const [loadedUrl, setLoadedUrl] = useState('');
  const [imageDets, setImageDets] = useState<Detection[]>([]);
  const [showBoxes, setShowBoxes] = useState(true);
  const [flash, setFlash] = useState(false);
  const [selected, setSelected] = useState<Detection | null>(null);

  const isWebcam = activeStreamId === 'webcam';
  const isLocal = activeStreamId === 'local';
  const threshold = confidenceThreshold / 100;

  useEffect(() => {
    const el = panelRef.current;
    if (!el) return;

    const observer = new ResizeObserver(() => {
      setPanel({ w: el.clientWidth, h: el.clientHeight });
    });

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Start the webcam when selected; stop its tracks when switching away.
  useEffect(() => {
    if (!isWebcam) return;

    let cancelled = false;
    let stream: MediaStream | null = null;
    setError('');

    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Webcam access is unavailable in this browser or page context.');
      return () => {
        cancelled = true;
        setCameraReady(false);
      };
    }

    navigator.mediaDevices
      .getUserMedia({ video: true })
      .then((cameraStream) => {
        if (cancelled) {
          cameraStream.getTracks().forEach((track) => track.stop());
          return;
        }

        stream = cameraStream;
        const video = videoRef.current;

        if (video) {
          video.srcObject = cameraStream;
          video.play().catch(() => {});
        }

        setCameraReady(true);
      })
      .catch((cameraError) => {
        if (!cancelled) setError(String(cameraError));
      });

    return () => {
      cancelled = true;
      stream?.getTracks().forEach((track) => track.stop());

      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }

      setCameraReady(false);
    };
  }, [isWebcam]);

  // Keep the webcam's play state in sync with the pause button.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !cameraReady) return;

    if (isFeedPaused) video.pause();
    else video.play().catch(() => {});
  }, [isFeedPaused, cameraReady]);

  const liveOn = isWebcam && cameraReady && !isFeedPaused;

  const { detections: liveDets, fps, latency } = useDetectionLoop(
    liveOn ? videoRef.current : null,
    liveOn,
    threshold
  );

  // Report measured webcam FPS and inference latency.
  useEffect(() => {
    if (liveOn) onTelemetry({ fps, latency });
  }, [fps, latency, liveOn, onTelemetry]);

  // Reset the header when leaving the Monitor.
  useEffect(() => {
    return () => onTelemetry({ fps: 0, latency: 0 });
  }, [onTelemetry]);

  // Clear the previous result when the selected input changes.
  useEffect(() => {
    setError('');
    setImageDets([]);
    onDetections([], 'pending');
  }, [activeStreamId, uploadedUrl, onDetections]);

  // Send completed webcam results to the app for Analytics and Gallery.
  useEffect(() => {
    if (liveOn && latency > 0) {
      onDetections(liveDets, 'complete');
    }
  }, [liveOn, liveDets, latency, onDetections]);

  // Run detection once on each uploaded image.
  useEffect(() => {
    if (!isLocal || isFeedPaused || !uploadedUrl || loadedUrl !== uploadedUrl) return;

    const image = imageRef.current;
    if (!image) return;

    let cancelled = false;
    setError('');
    setImageDets([]);
    onDetections([], 'pending');

    const startedAt = performance.now();

    detect(image, image.naturalWidth, image.naturalHeight, threshold)
      .then((results) => {
        if (cancelled) return;

        setImageDets(results);
        onDetections(results, 'complete');
        onTelemetry({
          fps: 0,
          latency: Math.round(performance.now() - startedAt),
        });
      })
      .catch((detectionError) => {
        if (cancelled) return;

        setError(String(detectionError));
        onDetections([], 'error');
      });

    return () => {
      cancelled = true;
    };
  }, [
    isLocal,
    isFeedPaused,
    uploadedUrl,
    loadedUrl,
    threshold,
    onDetections,
    onTelemetry,
  ]);

  const detections = isLocal ? imageDets : isWebcam ? liveDets : [];
  const sourceDims = isLocal ? imgDims : videoDims;
  const fit = fitRect(panel.w, panel.h, sourceDims.w, sourceDims.h);

  // Save a frame and its detection results in the session Gallery.
  const handleSnapshot = () => {
    const source = isLocal
      ? imageRef.current
      : isWebcam
        ? videoRef.current
        : null;

    if (!source || !sourceDims.w || !sourceDims.h) return;

    try {
      const canvas = document.createElement('canvas');
      canvas.width = sourceDims.w;
      canvas.height = sourceDims.h;

      const context = canvas.getContext('2d');
      if (!context) return;

      context.drawImage(source, 0, 0, sourceDims.w, sourceDims.h);

      const url = canvas.toDataURL('image/png');
      const snapshot = {
        url,
        sourceName: activeStreamName,
        detections: [...detections],
      };

      const link = document.createElement('a');
      link.href = url;
      link.download = `snapshot-${Date.now()}.png`;
      link.click();

      onSnapshot(snapshot);
      setFlash(true);
      window.setTimeout(() => setFlash(false), 1200);
    } catch (snapshotError) {
      setError(`Could not capture the frame: ${String(snapshotError)}`);
    }
  };

  let message = '';

  if (activeStreamId === 'ip_camera') {
    message =
      'IP camera input is not implemented in this build. Select Integrated Webcam or a local image in System Settings.';
  } else if (isLocal && !uploadedUrl) {
    message = 'No image loaded. Upload one in System Settings.';
  } else if (error) {
    message = `Error: ${error}`;
  }

  return (
    <div className="flex-1 flex flex-col p-4 md:p-6 gap-6 relative select-none">
      <AnimatePresence>
        {flash && (
          <motion.div
            initial={{ opacity: 1 }}
            animate={{ opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.6 }}
            className="absolute inset-0 bg-white pointer-events-none z-50 flex items-center justify-center"
          >
            <div className="bg-black/80 px-6 py-4 rounded border border-primary text-primary font-mono text-sm uppercase tracking-widest font-bold">
              Frame captured
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div
        ref={panelRef}
        className="relative flex-1 min-h-[350px] md:min-h-[450px] rounded-xl border border-primary/20 bg-[#070707] overflow-hidden group"
      >
        <div
          className="absolute inset-0 transition-transform duration-500 ease-out origin-center"
          style={{ transform: `scale(${zoom})` }}
        >
          <video
            ref={videoRef}
            muted
            playsInline
            onLoadedMetadata={(event) =>
              setVideoDims({
                w: event.currentTarget.videoWidth,
                h: event.currentTarget.videoHeight,
              })
            }
            className={`absolute inset-0 w-full h-full object-contain ${isWebcam ? '' : 'hidden'}`}
          />

          <img
            ref={imageRef}
            src={uploadedUrl || undefined}
            alt="Uploaded feed"
            onLoad={(event) => {
              setImgDims({
                w: event.currentTarget.naturalWidth,
                h: event.currentTarget.naturalHeight,
              });
              setLoadedUrl(uploadedUrl);
            }}
            onError={() => {
              setError('Unable to load the selected image.');
              onDetections([], 'error');
            }}
            className={`absolute inset-0 w-full h-full object-contain ${isLocal ? '' : 'hidden'}`}
          />

          <div className="scanline-effect" />

          {showBoxes && !isFeedPaused && fit && (
            <div className="absolute inset-0 pointer-events-none">
              {detections.map((d, index) => {
                const [x1, y1, x2, y2] = d.box;

                return (
                  <div
                    key={`${d.classId}-${index}`}
                    className="absolute border-2 border-primary text-primary bounding-box-glow-cyan"
                    style={{
                      left: fit.ox + x1 * fit.scale,
                      top: fit.oy + y1 * fit.scale,
                      width: (x2 - x1) * fit.scale,
                      height: (y2 - y1) * fit.scale,
                    }}
                  >
                    <div className="absolute -top-6 left-0 px-2 py-0.5 font-mono text-[9px] font-bold bg-primary text-on-primary uppercase">
                      {d.label}
                    </div>
                    <div className="absolute -bottom-6 right-0 text-[10px] font-mono font-bold glass-hud px-1.5 py-0.5 text-primary rounded-sm border border-primary/20">
                      {(d.score * 100).toFixed(1)}%
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {message && !isFeedPaused && (
          <div className="absolute inset-0 flex items-center justify-center z-10 p-6 text-center bg-black/80 font-mono text-xs text-on-surface-variant">
            {message}
          </div>
        )}

        {isFeedPaused && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/70 z-10">
            <span className="w-12 h-12 rounded-full border border-orange-400 flex items-center justify-center animate-pulse text-orange-400 mb-3 bg-orange-400/10">
              <Pause className="w-6 h-6" />
            </span>
            <span className="font-mono text-xs uppercase tracking-widest text-orange-400 font-bold">
              Feed suspended
            </span>
            <span className="text-[10px] text-on-surface-variant font-medium mt-1">
              Ready to resume monitoring
            </span>
          </div>
        )}

        <div className="absolute top-4 right-4 flex flex-col gap-2 z-20">
          <div className="glass-hud px-3 py-2 rounded-lg flex items-center gap-3">
            <Video className="w-4 h-4 text-primary animate-pulse" />
            <div>
              <p className="font-mono text-[9px] text-on-surface-variant leading-none font-bold">
                SOURCE
              </p>
              <p className="text-xs font-semibold uppercase text-on-surface select-text">
                {activeStreamName}
              </p>
            </div>
          </div>

          <div className="glass-hud px-3 py-2 rounded-lg w-[140px]">
            <div className="flex items-center justify-between gap-4 mb-1">
              <span className="font-mono text-[9px] text-on-surface-variant font-bold">
                ZOOM LEVEL
              </span>
              <span className="font-mono text-xs text-primary font-bold">
                {zoom.toFixed(1)}x
              </span>
            </div>
            <input
              id="hud-zoom-slider"
              type="range"
              min="1"
              max="2"
              step="0.1"
              value={zoom}
              onChange={(event) => setZoom(parseFloat(event.target.value))}
              className="w-full h-1 bg-outline-variant rounded-lg appearance-none cursor-pointer accent-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="absolute bottom-4 left-4 flex gap-2 z-20">
          <button
            id="zoom-reset-btn"
            onClick={() => setZoom(zoom >= 2 ? 1 : zoom + 0.2)}
            className="glass-hud p-2.5 rounded-full text-on-surface hover:text-primary hover:border-primary/50 transition-colors cursor-pointer"
            title="Incremental Zoom"
          >
            <ZoomIn className="w-4 h-4" />
          </button>

          <button
            id="toggle-boxes-btn"
            onClick={() => setShowBoxes(!showBoxes)}
            className={`glass-hud p-2.5 rounded-full transition-colors cursor-pointer ${
              showBoxes ? 'text-primary' : 'text-on-surface-variant'
            }`}
            title="Toggle Detection Boxes"
          >
            {showBoxes ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
          </button>

          <button
            id="snapshot-capture-btn"
            onClick={handleSnapshot}
            className="glass-hud p-2.5 rounded-full text-on-surface hover:text-primary hover:border-primary/50 transition-colors cursor-pointer"
            title="Save Snapshot (PNG)"
          >
            <Camera className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex justify-between items-end px-1 select-none">
          <h2 className="font-mono text-[10px] text-on-surface font-black tracking-wider uppercase">
            Current detections
          </h2>
          <span className="text-[10px] font-mono text-primary/80 uppercase font-black">
            Count: {detections.length}
          </span>
        </div>

        <div className="flex gap-4 overflow-x-auto pb-2 select-none no-scrollbar">
          {detections.length === 0 && (
            <p className="text-[11px] text-on-surface-variant">
              {isFeedPaused ? 'Feed paused.' : 'No objects above the confidence threshold.'}
            </p>
          )}

          {detections.map((d, index) => (
            <div
              key={`${d.classId}-${index}`}
              className="flex-shrink-0 w-44 bg-surface-container-low border border-outline-variant p-3 rounded-lg hover:border-primary/40 transition-colors"
            >
              <p className="font-mono text-[9px] text-on-surface-variant font-bold uppercase">
                Detection {index + 1}
              </p>
              <p className="text-sm font-bold text-on-surface mt-1 capitalize">{d.label}</p>
              <div className="flex justify-between items-center mt-3">
                <span className="font-mono text-[11px] text-primary font-bold">
                  {(d.score * 100).toFixed(0)}%
                </span>
                <button
                  onClick={() => setSelected(d)}
                  className="p-1 rounded-full text-on-surface-variant hover:text-primary hover:bg-surface-container-high transition-colors cursor-pointer"
                  title="View details"
                >
                  <Info className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-auto py-2 flex justify-center select-none">
        <button
          id="pause-feed-cta-btn"
          onClick={() => setIsFeedPaused(!isFeedPaused)}
          className={`px-12 py-3.5 rounded-full flex items-center gap-3 transition-all transform active:scale-95 font-mono text-xs tracking-widest font-black ${
            isFeedPaused
              ? 'bg-orange-500 text-black shadow-[0_0_20px_rgba(249,115,22,0.3)]'
              : 'bg-primary text-[#001f24] hover:brightness-105 shadow-[0_0_20px_rgba(0,229,255,0.3)]'
          }`}
        >
          {isFeedPaused ? (
            <>
              <Play className="w-4 h-4 fill-current" />
              <span>Resume monitoring</span>
            </>
          ) : (
            <>
              <Pause className="w-4 h-4 fill-current" />
              <span>Pause active feed</span>
            </>
          )}
        </button>
      </div>

      <AnimatePresence>
        {selected && (
          <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-4 z-50">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-surface-container-low max-w-sm w-full rounded-xl border border-outline-variant overflow-hidden"
            >
              <div className="p-5 space-y-4">
                <div>
                  <h3 className="font-mono text-[10px] text-on-surface-variant font-bold uppercase">
                    Class
                  </h3>
                  <p className="text-sm font-bold text-on-surface capitalize">{selected.label}</p>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <h3 className="font-mono text-[10px] text-on-surface-variant font-bold uppercase">
                      Confidence
                    </h3>
                    <p className="text-xs font-mono text-primary font-bold">
                      {(selected.score * 100).toFixed(2)}%
                    </p>
                  </div>
                  <div>
                    <h3 className="font-mono text-[10px] text-on-surface-variant font-bold uppercase">
                      Source
                    </h3>
                    <p className="text-xs font-mono text-on-surface font-semibold">
                      {isLocal ? 'Uploaded image' : isWebcam ? 'Live webcam' : 'Unavailable'}
                    </p>
                  </div>
                </div>

                <div>
                  <h3 className="font-mono text-[10px] text-on-surface-variant font-bold uppercase">
                    Box (source pixels)
                  </h3>
                  <p className="text-xs font-mono text-on-surface-variant">
                    x1, y1, x2, y2: {selected.box.map((value) => Math.round(value)).join(', ')}
                  </p>
                </div>

                <button
                  onClick={() => setSelected(null)}
                  className="w-full py-2.5 bg-surface-container-high border border-outline-variant hover:text-primary hover:border-primary/50 text-xs font-mono font-bold tracking-wider transition-colors uppercase rounded"
                >
                  Dismiss
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}