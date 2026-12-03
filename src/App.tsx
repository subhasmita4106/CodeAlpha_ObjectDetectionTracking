/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useState } from 'react';
import CabinetLayout from './components/CabinetLayout';
import MonitorView from './components/MonitorView';
import GalleryView, {
  type DetectionStatus,
  type GalleryItem,
} from './components/GalleryView';
import AnalyticsView, { type TelemetrySample } from './components/AnalyticsView';
import SettingsView from './components/SettingsView';
import type { AppTab, SystemConfig } from './types';
import type { Detection } from './lib/detector';

const MAX_SAMPLES = 300;
const MAX_GALLERY_ITEMS = 20;
const SAMPLE_INTERVAL_MS = 1000;

function makeId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('monitor');
  const [zoom, setZoom] = useState(1);
  const [isFeedPaused, setIsFeedPaused] = useState(false);
  const [activeStreamName, setActiveStreamName] = useState('Integrated Webcam');
  const [uploadedUrl, setUploadedUrl] = useState('');
  const [telemetry, setTelemetry] = useState({ fps: 0, latency: 0 });
  const [history, setHistory] = useState<TelemetrySample[]>([]);
  const [galleryItems, setGalleryItems] = useState<GalleryItem[]>([]);
  const [activeGalleryItemId, setActiveGalleryItemId] = useState<string | null>(null);
  const [detections, setDetections] = useState<Detection[]>([]);
  const [detectionStatus, setDetectionStatus] = useState<DetectionStatus>('pending');

  const [config, setConfig] = useState<SystemConfig>({
    neuralArchitecture: 'YOLO_v8',
    confidenceThreshold: 50,
    developerOverride: false,
    activeStreamId: 'webcam',
  });

  const setActiveStreamId = useCallback((id: 'webcam' | 'local' | 'ip_camera') => {
    setConfig((previous) => ({ ...previous, activeStreamId: id }));
    if (id !== 'local') setActiveGalleryItemId(null);
  }, []);

  const handleTelemetry = useCallback((next: { fps: number; latency: number }) => {
    setTelemetry(next);

    if (next.fps <= 0 && next.latency <= 0) return;

    setHistory((previous) => {
      const now = Date.now();
      const last = previous[previous.length - 1];

      if (last && now - last.t < SAMPLE_INTERVAL_MS) return previous;

      const updated = [...previous, { t: now, fps: next.fps, latency: next.latency }];
      return updated.length > MAX_SAMPLES ? updated.slice(-MAX_SAMPLES) : updated;
    });
  }, []);

  const handleDetectionResults = useCallback(
    (next: Detection[], status: DetectionStatus) => {
      setDetections(next);
      setDetectionStatus(status);

      if (!activeGalleryItemId) return;

      setGalleryItems((previous) =>
        previous.map((item) =>
          item.id === activeGalleryItemId
            ? { ...item, detections: next, status }
            : item
        )
      );
    },
    [activeGalleryItemId]
  );

  const handleImageUploaded = (url: string) => {
    const item: GalleryItem = {
      id: makeId(),
      url,
      time: new Date().toLocaleString(),
      sourceName: 'Uploaded image',
      kind: 'upload',
      detections: [],
      status: 'pending',
    };

    setActiveGalleryItemId(item.id);
    setGalleryItems((previous) => [item, ...previous].slice(0, MAX_GALLERY_ITEMS));
    setConfig((previous) => ({ ...previous, activeStreamId: 'local' }));
    setUploadedUrl(url);
    setActiveTab('monitor');
  };

  const handleSnapshot = useCallback(
    (snapshot: { url: string; sourceName: string; detections: Detection[] }) => {
      const item: GalleryItem = {
        id: makeId(),
        url: snapshot.url,
        time: new Date().toLocaleString(),
        sourceName: snapshot.sourceName,
        kind: 'snapshot',
        detections: snapshot.detections,
        status: 'complete',
      };

      setGalleryItems((previous) => [item, ...previous].slice(0, MAX_GALLERY_ITEMS));
    },
    []
  );

  const openGalleryItem = useCallback(
    (item: GalleryItem) => {
      setActiveGalleryItemId(item.id);
      setDetections(item.detections);
      setDetectionStatus('pending');
      setUploadedUrl(item.url);
      setActiveStreamName(item.sourceName);
      setActiveStreamId('local');
      setActiveTab('monitor');
    },
    [setActiveStreamId]
  );

  return (
    <CabinetLayout
      activeTab={activeTab}
      setActiveTab={setActiveTab}
      telemetry={telemetry}
      isFeedPaused={isFeedPaused}
    >
      {activeTab === 'monitor' && (
        <MonitorView
          zoom={zoom}
          setZoom={setZoom}
          isFeedPaused={isFeedPaused}
          setIsFeedPaused={setIsFeedPaused}
          activeStreamName={activeStreamName}
          activeStreamId={config.activeStreamId}
          uploadedUrl={uploadedUrl}
          confidenceThreshold={config.confidenceThreshold}
          onTelemetry={handleTelemetry}
          onDetections={handleDetectionResults}
          onSnapshot={handleSnapshot}
        />
      )}

      {activeTab === 'gallery' && (
        <GalleryView items={galleryItems} onOpen={openGalleryItem} />
      )}

      {activeTab === 'analytics' && (
        <AnalyticsView
          history={history}
          current={telemetry}
          detections={detections}
          detectionStatus={detectionStatus}
        />
      )}

      {activeTab === 'settings' && (
        <SettingsView
          config={config}
          setConfig={setConfig}
          setActiveStreamId={setActiveStreamId}
          setActiveStreamName={setActiveStreamName}
          onImageUploaded={handleImageUploaded}
        />
      )}
    </CabinetLayout>
  );
}ocal');
    setActiveStreamName('Uploaded image');
    setActiveTab('monitor');
  };

  return (
    <CabinetLayout
      activeTab={activeTab}
      setActiveTab={setActiveTab}
      telemetry={telemetry}
      isFeedPaused={isFeedPaused}
    >
      {activeTab === 'monitor' && (
        <MonitorView
          zoom={zoom}
          setZoom={setZoom}
          isFeedPaused={isFeedPaused}
          setIsFeedPaused={setIsFeedPaused}
          activeStreamName={activeStreamName}
          activeStreamId={config.activeStreamId}
          uploadedUrl={uploadedUrl}
          confidenceThreshold={config.confidenceThreshold}
          onTelemetry={handleTelemetry}
        />
      )}

      {activeTab === 'gallery' && <GalleryView uploads={uploads} onOpen={openUpload} />}

      {activeTab === 'analytics' && <AnalyticsView history={history} current={telemetry} />}

      {activeTab === 'settings' && (
        <SettingsView
          config={config}
          setConfig={setConfig}
          setActiveStreamId={setActiveStreamId}
          setActiveStreamName={setActiveStreamName}
          onImageUploaded={handleImageUploaded}
        />
      )}
    </CabinetLayout>
  );
}